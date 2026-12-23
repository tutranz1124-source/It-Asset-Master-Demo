import { randomUUID } from 'node:crypto';
import { normalizeTag } from '../domain.mjs';

const IDENTITY_BUCKETS = ['confident_unique', 'potential_review', 'conflicting', 'unmatched', 'invalid_missing'];
const ASSIGNMENT_BUCKETS = [
  'new_proposed',
  'confirmed_unchanged',
  'proposed_reassignment',
  'proposed_unassignment',
  'ambiguous_identity',
  'conflicting_asset',
  'unmatched_record',
];

function extractRowFields(row, mappingByColumnId = null) {
  if (!mappingByColumnId || typeof mappingByColumnId !== 'object') {
    return {
      assetTag: String(row.assetTag || row.tag || '').trim(),
      email: String(row.userEmail || row.email || '').trim().toLowerCase(),
      staffCode: String(row.employeeIdCode || row.staffCode || '').trim(),
      assignedName: String(row.assignedUser || row.name || '').trim(),
    };
  }
  const out = { assetTag: '', email: '', staffCode: '', assignedName: '' };
  for (const [colId, target] of Object.entries(mappingByColumnId)) {
    const val = String(row[colId] ?? '').trim();
    if (!val) continue;
    if (target === 'assetTag' || target === 'tag') out.assetTag = val;
    else if (target === 'userEmail' || target === 'email') out.email = val.toLowerCase();
    else if (target === 'employeeIdCode' || target === 'staffCode') out.staffCode = val;
    else if (target === 'assignedUser' || target === 'name') out.assignedName = val;
  }
  return out;
}

export async function handleOfficialImportRpc({ store, state, activeAssets, method, arg0, expectedRevision }) {
  switch (method) {
    case 'arianeImportPreview': {
      const p = arg0 && typeof arg0 === 'object' ? arg0 : null;
      const rows = Array.isArray(p?.rows) ? p.rows : null;
      if (!rows || rows.length === 0 || rows.length > 5000) {
        return { status: 400, revision: state.revision, body: { success: false, code: 'INVALID_CSV_ROW', message: 'Preview requires 1 to 5000 rows.' } };
      }

      const identityResults = Object.fromEntries(IDENTITY_BUCKETS.map((b) => [b, []]));
      const assignmentResults = Object.fromEntries(ASSIGNMENT_BUCKETS.map((b) => [b, []]));
      const tagCounts = new Map();
      for (const r of rows) {
        const f = extractRowFields(r || {}, p.mappingByColumnId);
        const nt = normalizeTag(f.assetTag);
        if (nt) tagCounts.set(nt, (tagCounts.get(nt) || 0) + 1);
      }
      const dbTagCounts = new Map();
      for (const a of activeAssets) {
        const nt = normalizeTag(a.tag);
        if (nt) dbTagCounts.set(nt, (dbTagCounts.get(nt) || 0) + 1);
      }

      for (let i = 0; i < rows.length; i++) {
        const rowNum = i + 1;
        const fields = extractRowFields(rows[i] || {}, p.mappingByColumnId);
        const normTag = normalizeTag(fields.assetTag);
        const matchedAsset = normTag ? activeAssets.find((a) => normalizeTag(a.tag) === normTag) : null;

        let matchedStaff = null;
        let idCat = 'unmatched';
        if (!fields.email && !fields.staffCode && !fields.assignedName) {
          idCat = 'invalid_missing';
        } else {
          const byCode = fields.staffCode ? state.staff.filter((s) => s.staffCode && s.staffCode.toLowerCase() === fields.staffCode.toLowerCase()) : [];
          const byEmail = fields.email ? state.staff.filter((s) => s.email.toLowerCase() === fields.email) : [];
          if (byCode.length === 1 && byEmail.length === 1 && byCode[0].id !== byEmail[0].id) {
            idCat = 'conflicting';
          } else if (byCode.length === 1) {
            matchedStaff = byCode[0];
            idCat = 'confident_unique';
          } else if (byEmail.length === 1) {
            matchedStaff = byEmail[0];
            idCat = 'confident_unique';
          } else if (fields.assignedName) {
            const byName = state.staff.filter((s) => s.name.trim().toLowerCase() === fields.assignedName.toLowerCase());
            if (byName.length === 1) {
              matchedStaff = byName[0];
              idCat = 'potential_review';
            } else if (byName.length > 1) {
              idCat = 'conflicting';
            }
          }
        }
        identityResults[idCat].push({
          rowNum,
          category: idCat,
          staffId: matchedStaff?.id || '',
          email: fields.email,
          employeeIdCode: fields.staffCode,
          assignedUser: fields.assignedName,
        });

        let assignClass = 'unmatched_record';
        if (!normTag || !matchedAsset) {
          assignClass = 'unmatched_record';
        } else if ((tagCounts.get(normTag) || 0) > 1 || (dbTagCounts.get(normTag) || 0) > 1) {
          assignClass = 'conflicting_asset';
        } else if (idCat === 'conflicting' || idCat === 'potential_review') {
          assignClass = 'ambiguous_identity';
        } else if (!['Available', 'Checked out'].includes(matchedAsset.status)) {
          assignClass = 'conflicting_asset';
        } else if (!matchedStaff && idCat === 'invalid_missing') {
          assignClass = matchedAsset.staffId ? 'proposed_unassignment' : 'confirmed_unchanged';
        } else if (matchedStaff) {
          if (matchedStaff.status !== 'Active') {
            assignClass = 'ambiguous_identity';
          } else if (matchedAsset.staffId === matchedStaff.id) {
            assignClass = 'confirmed_unchanged';
          } else if (!matchedAsset.staffId) {
            assignClass = 'new_proposed';
          } else {
            assignClass = 'proposed_reassignment';
          }
        }
        assignmentResults[assignClass].push({
          rowNum,
          classification: assignClass,
          assetTag: matchedAsset ? matchedAsset.tag : fields.assetTag,
          staffId: matchedStaff?.id || '',
          staffName: matchedStaff?.name || fields.assignedName,
        });
      }

      const identitySummary = Object.fromEntries(IDENTITY_BUCKETS.map((b) => [b, identityResults[b].length]));
      const assignmentSummary = Object.fromEntries(ASSIGNMENT_BUCKETS.map((b) => [b, assignmentResults[b].length]));
      const summary = { totalRows: rows.length, identitySummary, assignmentSummary };

      const sessionId = 'ariane_sess_' + randomUUID().replace(/-/g, '').slice(0, 16);
      const expiresAtUtc = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
      const session = {
        sessionId,
        dbRevision: expectedRevision + 1,
        assetRevision: expectedRevision + 1,
        staffRevision: expectedRevision + 1,
        expiresAtUtc,
        claimed: false,
        summary,
        identityResults,
        assignmentResults,
      };

      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: { type: 'ariane.session.save', data: { session } },
      });

      return {
        status: 200,
        revision: out.state.revision,
        body: {
          success: true,
          importSessionId: sessionId,
          dbRevision: out.state.revision,
          expiresAtUtc,
          summary,
          identityResults,
          assignmentResults,
        },
      };
    }

    case 'getArianeImportSession': {
      const sId = String(typeof arg0 === 'object' && arg0 ? (arg0.importSessionId || arg0.sessionId) : arg0 || '').trim();
      const sess = (state.arianeImportSessions || []).find((s) => s.sessionId === sId);
      const exp = Date.parse(sess?.expiresAtUtc);
      if (!sess || !Number.isFinite(exp) || exp <= Date.now()) {
        return { status: 404, revision: state.revision, body: { success: false, code: 'SESSION_NOT_FOUND', message: 'Import preview session not found or expired.' } };
      }
      if (sess.claimed || sess.dbRevision !== state.revision) {
        return { status: 409, revision: state.revision, body: { success: false, code: 'STALE_SESSION', message: 'Run a new authoritative preview.' } };
      }
      return {
        status: 200,
        revision: state.revision,
        body: {
          success: true,
          session: {
            sessionId: sess.sessionId,
            dbRevision: sess.dbRevision,
            assetRevision: sess.assetRevision,
            staffRevision: sess.staffRevision,
            expiresAtUtc: sess.expiresAtUtc,
            claimed: false,
          },
          dbRevision: state.revision,
        },
      };
    }

    case 'confirmStaffIdentityLink': {
      const p = arg0 && typeof arg0 === 'object' ? arg0 : null;
      if (!p || p.confirmed !== true) {
        return { status: 400, revision: state.revision, body: { success: false, code: 'CONFIRMATION_REQUIRED', message: 'Explicit confirmation of one employee identity link is required.' } };
      }
      const staffId = String(p.staffId || '').trim();
      const code = String(p.employeeIdCode || '').trim().toUpperCase();
      const reason = String(p.reason || '').trim();
      const sessionId = String(p.importSessionId || '').trim();
      if (!staffId || !code || reason.length < 3 || !sessionId) {
        return { status: 400, revision: state.revision, body: { success: false, code: 'INVALID_CONFIRMATION_INPUT', message: 'Staff ID, external code, reason, and preview session are required.' } };
      }
      if (!/^[A-Z0-9_-]{2,30}$/.test(code)) {
        return { status: 400, revision: state.revision, body: { success: false, code: 'INVALID_ID_CODE', message: 'External code must contain 2 to 30 letters, digits, underscores, or hyphens.' } };
      }
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: { type: 'ariane.identity.confirm', data: { sessionId, staffId, employeeIdCode: code, reason } },
      });
      return {
        status: 200,
        revision: out.state.revision,
        body: { success: true, staffId, employeeIdCode: code, message: 'Staff identity link confirmed.', dbRevision: out.state.revision },
      };
    }

    case 'arianeAssignmentCommit': {
      const p = arg0 && typeof arg0 === 'object' ? arg0 : {};
      const sessionId = String(p.importSessionId || '').trim();
      if (!sessionId) {
        return { status: 400, revision: state.revision, body: { success: false, code: 'INVALID_INPUT', message: 'Import session ID is required.' } };
      }
      const selectedRows = Array.isArray(p.selectedRows) ? p.selectedRows : null;
      const out = await store.mutate({
        requestId: randomUUID(),
        expectedRevision,
        command: { type: 'ariane.commit', data: { sessionId, selectedRows } },
      });
      const full = await store.read();
      const committed = (full.arianeImportSessions || []).find((s) => s.sessionId === sessionId);
      const appliedCount = committed?.commitSummary?.appliedCount ?? 0;
      const skippedCount = committed?.commitSummary?.skippedCount ?? 0;
      return {
        status: 200,
        revision: out.state.revision,
        body: {
          success: true,
          importSessionId: sessionId,
          appliedCount,
          skippedCount,
          message: `Committed ${appliedCount} assignment(s) (${skippedCount} skipped).`,
          dbRevision: out.state.revision,
        },
      };
    }

    default:
      return null;
  }
}
