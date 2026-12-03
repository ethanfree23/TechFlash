import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { documentsAPI } from '../../../api/api';
import {
  LICENSE_IMAGE_ACCEPT,
  displayLicenseNumber,
  extractDocumentsList,
  isAllowedLicenseImageFile,
  isTechnicianCertificateDocument,
  presentLicenseCard,
} from '../../../utils/licenseCredentials';
import { mediaUrlWithCacheBust } from '../../../utils/mediaUrl';

const inputClass =
  'w-full min-h-12 rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 outline-none focus:border-tf-orange focus:ring-2 focus:ring-tf-orange/20';

const PLACEHOLDER_TITLES = new Set(['self-reported via ghl intake', 'ghl_self_reported']);

function rawTitle(doc) {
  const raw = String(doc?.issuer || '').trim();
  return PLACEHOLDER_TITLES.has(raw.toLowerCase()) ? '' : raw;
}

function credentialIssues(doc) {
  const issues = [];
  if (!rawTitle(doc)) issues.push('title');
  if (doc?.has_file === false || !doc?.file_url) issues.push('photo');
  return issues;
}

const EMPTY_FORM = { title: '', number: '', file: null };

export default function LicenseCredentialsStep({ profileId, onStatusChange, onChanged }) {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [formError, setFormError] = useState('');
  const fileRef = useRef(null);

  const loadDocs = useCallback(async () => {
    try {
      const payload = await documentsAPI.getAll();
      const list = extractDocumentsList(payload).filter((d) => isTechnicianCertificateDocument(d, profileId));
      setDocs(list);
      return list;
    } catch (e) {
      setFormError(e?.message || 'Could not load your licenses.');
      return [];
    } finally {
      setLoading(false);
    }
  }, [profileId]);

  useEffect(() => {
    if (!profileId) return;
    loadDocs();
  }, [profileId, loadDocs]);

  useEffect(() => {
    onStatusChange?.({
      loaded: !loading,
      count: docs.length,
      incomplete: docs.filter((d) => credentialIssues(d).length > 0),
    });
  }, [docs, loading, onStatusChange]);

  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl],
  );

  const cards = useMemo(
    () =>
      docs.map((doc) => ({
        doc,
        card: presentLicenseCard(doc, (url, updatedAt) => mediaUrlWithCacheBust(url, updatedAt)),
        issues: credentialIssues(doc),
      })),
    [docs],
  );

  const editingDoc = docs.find((d) => d.id === editingId) || null;
  const editingHasPhoto = editingDoc ? credentialIssues(editingDoc).indexOf('photo') === -1 : false;
  const showForm = formOpen || (!loading && docs.length === 0);

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setPreviewUrl(null);
    setEditingId(null);
    setFormError('');
    setFormOpen(false);
  };

  const startAdd = () => {
    setForm(EMPTY_FORM);
    setPreviewUrl(null);
    setEditingId(null);
    setFormError('');
    setFormOpen(true);
  };

  const startEdit = (doc) => {
    setForm({ title: rawTitle(doc), number: displayLicenseNumber(doc), file: null });
    setPreviewUrl(null);
    setEditingId(doc.id);
    setFormError('');
    setFormOpen(true);
  };

  const handleFile = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const check = isAllowedLicenseImageFile(file);
    if (!check.ok) {
      setFormError(check.message);
      return;
    }
    setFormError('');
    setForm((prev) => ({ ...prev, file }));
    setPreviewUrl(URL.createObjectURL(file));
  };

  const save = async () => {
    const title = form.title.trim();
    if (!title) {
      setFormError('Enter the license or issuer title (for example, “Texas TDLR Electrician License”).');
      return;
    }
    if (!form.file && !(editingId && editingHasPhoto)) {
      setFormError('Add a photo of your license before saving.');
      return;
    }
    if (!profileId) {
      setFormError('Your profile is still loading. Try again in a moment.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const fd = new FormData();
      if (form.file) fd.append('file', form.file);
      fd.append('issuer', title);
      if (editingId) {
        fd.append('document_number', form.number.trim());
        await documentsAPI.update(editingId, fd);
      } else {
        fd.append('uploadable_type', 'TechnicianProfile');
        fd.append('uploadable_id', profileId);
        fd.append('doc_type', 'certificate');
        if (form.number.trim()) fd.append('document_number', form.number.trim());
        await documentsAPI.upload(fd);
      }
      await loadDocs();
      resetForm();
      await onChanged?.();
    } catch (e) {
      setFormError(e?.message || 'Could not save your license. Try again.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p className="text-sm text-slate-500">Loading licenses…</p>;

  const currentPreview = previewUrl || null;

  return (
    <div className="space-y-4">
      {cards.length > 0 ? (
        <ul className="space-y-3" aria-label="Saved licenses">
          {cards.map(({ doc, card, issues }) => (
            <li
              key={doc.id}
              className={`flex items-center gap-4 rounded-2xl border p-3 ${
                issues.length > 0 ? 'border-amber-300 bg-amber-50' : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                {card.imageUrl ? (
                  <img src={card.imageUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span className="px-1 text-center text-[11px] font-semibold text-amber-800">Photo missing</span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-900">
                  {rawTitle(doc) || <span className="text-amber-800">Title missing</span>}
                </p>
                <p className="text-xs text-slate-600">
                  {card.licenseNumber ? `# ${card.licenseNumber}` : 'No number'} · {card.statusLabel}
                </p>
                {issues.length > 0 ? (
                  <p className="mt-0.5 text-xs font-medium text-amber-800">
                    Add the {issues.join(' and ')} to finish this license.
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => startEdit(doc)}
                className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Edit
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {showForm ? (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-sm font-bold text-slate-900">{editingId ? 'Edit license' : 'Add a license or certification'}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-sm font-semibold text-slate-800">
                Issuer / document title<span className="text-tf-orange"> *</span>
              </span>
              <input
                className={`${inputClass} mt-1.5`}
                value={form.title}
                onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                placeholder="e.g. Texas TDLR Electrician License"
              />
            </label>
            <label className="block">
              <span className="text-sm font-semibold text-slate-800">
                License / credential number <span className="font-normal text-slate-400">(optional)</span>
              </span>
              <input
                className={`${inputClass} mt-1.5`}
                value={form.number}
                onChange={(e) => setForm((prev) => ({ ...prev, number: e.target.value }))}
                placeholder="e.g. TECL-123456"
              />
              <span className="mt-1 block text-xs text-slate-500">Leave blank if it has no number.</span>
            </label>
          </div>

          <div className="flex items-center gap-4">
            <div
              className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-slate-300 bg-white"
              data-testid="license-preview"
            >
              {currentPreview ? (
                <img src={currentPreview} alt="License preview" className="h-full w-full object-cover" />
              ) : editingDoc && editingHasPhoto ? (
                <img
                  src={presentLicenseCard(editingDoc, mediaUrlWithCacheBust).imageUrl || ''}
                  alt="Current license"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="px-2 text-center text-xs font-medium text-slate-500">No image on file</span>
              )}
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-800">
                License photo<span className="text-tf-orange"> *</span>
              </p>
              <p className="text-xs text-slate-500">A clear photo of the license or certificate (JPEG, PNG, WebP).</p>
              <input
                ref={fileRef}
                type="file"
                accept={LICENSE_IMAGE_ACCEPT}
                className="hidden"
                onChange={handleFile}
                data-testid="license-file-input"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="mt-2 min-h-10 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-100"
              >
                {form.file || editingHasPhoto ? 'Change photo' : 'Add photo'}
              </button>
              {form.file ? <p className="mt-1 text-xs text-slate-500">{form.file.name}</p> : null}
            </div>
          </div>

          {formError ? <p className="text-sm font-medium text-red-600">{formError}</p> : null}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={save}
              disabled={saving}
              className="min-h-11 rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save license'}
            </button>
            {docs.length > 0 ? (
              <button
                type="button"
                onClick={resetForm}
                disabled={saving}
                className="min-h-11 rounded-xl border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={startAdd}
          className="min-h-11 rounded-xl border border-dashed border-slate-400 bg-white px-5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
        >
          + Add another license
        </button>
      )}
      {!showForm && formError ? <p className="text-sm font-medium text-red-600">{formError}</p> : null}
    </div>
  );
}
