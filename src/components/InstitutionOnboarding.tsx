import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Check,
  FileText,
  Palette,
  Plus,
  Upload,
} from 'lucide-react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, storage } from '../lib/firebase';
import { SEED_INSTITUTIONS } from '../data/seedInstitutions';

interface InstitutionOnboardingProps {
  onNavigate: (path: string) => void;
}

const DEFAULT_DOC_TYPE_OPTIONS = [
  'TOR',
  'COR',
  'Diploma',
  'Certification',
  'Good Moral',
  'Honorable Dismissal',
  'Certificate of Enrollment',
  'Certificate of Graduation',
];

const COLOR_PRESETS = [
  { label: 'Deep Navy', hex: '#1E3A5F' },
  { label: 'Forest Green', hex: '#24563C' },
  { label: 'Institutional Burgundy', hex: '#6B2737' },
  { label: 'Slate Charcoal', hex: '#2C3E50' },
];

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 60);
}

export function InstitutionOnboarding({ onNavigate }: InstitutionOnboardingProps) {
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEditedManually, setSlugEditedManually] = useState(false);
  const [emailDomain, setEmailDomain] = useState('');
  const [primaryColor, setPrimaryColor] = useState('#1E3A5F');
  const [logoUrl, setLogoUrl] = useState('');
  const [logoUploading, setLogoUploading] = useState(false);

  const [selectedDocs, setSelectedDocs] = useState<string[]>([
    'TOR',
    'COR',
    'Diploma',
    'Certification',
  ]);
  const [customDocInput, setCustomDocInput] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleNameChange(val: string) {
    setName(val);
    if (!slugEditedManually) {
      setSlug(slugify(val));
    }
  }

  function toggleDocType(docType: string) {
    setSelectedDocs((prev) =>
      prev.includes(docType)
        ? prev.filter((d) => d !== docType)
        : [...prev, docType]
    );
  }

  function handleAddCustomDoc() {
    const clean = customDocInput.trim();
    if (!clean) return;
    if (!selectedDocs.includes(clean)) {
      setSelectedDocs((prev) => [...prev, clean]);
    }
    setCustomDocInput('');
  }

  async function handleLogoUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError('Logo image must be 2MB or smaller.');
      return;
    }

    setLogoUploading(true);
    setError(null);
    try {
      const targetSlug = slug || slugify(name) || `inst-${Date.now()}`;
      const storageRef = ref(
        storage,
        `institutionLogos/${targetSlug}/${Date.now()}-${file.name}`
      );
      await uploadBytes(storageRef, file);
      const url = await getDownloadURL(storageRef);
      setLogoUrl(url);
    } catch {
      setError(
        'Logo upload unavailable right now. You can paste a direct HTTPS logo URL or skip the logo.'
      );
    } finally {
      setLogoUploading(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const cleanName = name.trim();
    const cleanSlug = slugify(slug);
    const cleanDomain = emailDomain.trim().toLowerCase().replace(/^@/, '');

    if (!cleanName) {
      setError('Enter the institution name.');
      return;
    }
    if (cleanSlug.length < 2) {
      setError('Slug must be at least 2 characters (lowercase letters, numbers, hyphens).');
      return;
    }
    if (!cleanDomain.includes('.')) {
      setError('Enter a valid institutional email domain (e.g., university.edu.ph).');
      return;
    }
    if (selectedDocs.length === 0) {
      setError('Select at least one document type.');
      return;
    }

    setSubmitting(true);
    try {
      const instRef = doc(db, 'institutions', cleanSlug);
      const existing = await getDoc(instRef);
      if (existing.exists()) {
        setError(
          `The slug "${cleanSlug}" is already registered. Choose another slug or open /${cleanSlug}/login.`
        );
        setSubmitting(false);
        return;
      }

      await setDoc(instRef, {
        name: cleanName,
        slug: cleanSlug,
        emailDomain: cleanDomain,
        primaryColor,
        documentTypes: selectedDocs,
        ...(logoUrl.trim() ? { logoUrl: logoUrl.trim() } : {}),
        createdAt: serverTimestamp(),
      });

      onNavigate(`/${cleanSlug}/login`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to onboard institution. Check your inputs and try again.'
      );
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F6F3] text-[#1C2024] flex flex-col">
      <header
        className="text-white border-b border-black/15"
        style={{ backgroundColor: primaryColor }}
      >
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt="Institution logo preview"
                className="w-7 h-7 rounded-sm object-cover bg-white"
              />
            ) : (
              <div className="w-7 h-7 rounded-sm bg-white/15 border border-white/20 flex items-center justify-center">
                <FileText className="w-4 h-4 text-white" aria-hidden="true" />
              </div>
            )}
            <span className="font-semibold tracking-tight text-base">
              {name.trim() || 'DocTrack'}
            </span>
            <span className="hidden sm:inline text-white/30">|</span>
            <span className="hidden sm:inline text-white/80 text-sm">
              Institution Onboarding
            </span>
          </div>
          <span className="font-mono text-xs px-2 py-0.5 rounded-sm bg-white/12 text-white/90">
            /onboard
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-8 sm:py-10 space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-[#1C2024] tracking-tight">
            Onboard a University or College
          </h1>
          <p className="mt-1.5 text-sm text-[#555E68] leading-relaxed">
            Configure your institution&apos;s isolated DocTrack portal with custom branding,
            email domain restrictions, and offered academic documents.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-white border border-[#DCD9D0] rounded-md overflow-hidden divide-y divide-[#E6E4DD]"
        >
          {error && (
            <div className="px-5 pt-5">
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3 rounded-sm border border-[#C97A2B]/40 bg-[#FDF6EE] text-sm text-[#7C4712]"
              >
                <AlertTriangle
                  className="w-4 h-4 text-[#C97A2B] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{error}</span>
              </div>
            </div>
          )}

          {/* Identity & Slug */}
          <div className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#1C2024]">
              <Building2 className="w-4 h-4 text-[#1E3A5F]" aria-hidden="true" />
              <span>Institution Identity</span>
            </div>

            <div>
              <label
                htmlFor="inst-name"
                className="block text-sm font-medium text-[#1C2024] mb-1"
              >
                Institution name
              </label>
              <input
                id="inst-name"
                type="text"
                required
                maxLength={120}
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="e.g., Cebu Institute of Arts & Sciences"
                className="w-full px-3 py-2 text-sm bg-white border border-[#C9C6BE] rounded-sm focus:outline-none focus:border-[#1E3A5F]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="inst-slug"
                  className="block text-sm font-medium text-[#1C2024] mb-1"
                >
                  Portal URL slug
                </label>
                <input
                  id="inst-slug"
                  type="text"
                  required
                  maxLength={60}
                  value={slug}
                  onChange={(e) => {
                    setSlugEditedManually(true);
                    setSlug(slugify(e.target.value));
                  }}
                  placeholder="cebu-institute"
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#C9C6BE] rounded-sm focus:outline-none focus:border-[#1E3A5F]"
                />
                <p className="mt-1 font-mono text-[11px] text-[#6B7280] truncate">
                  /{slug || 'your-slug'}/login
                </p>
              </div>

              <div>
                <label
                  htmlFor="inst-domain"
                  className="block text-sm font-medium text-[#1C2024] mb-1"
                >
                  Institutional email domain
                </label>
                <input
                  id="inst-domain"
                  type="text"
                  required
                  maxLength={120}
                  value={emailDomain}
                  onChange={(e) => setEmailDomain(e.target.value)}
                  placeholder="cias.edu.ph"
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#C9C6BE] rounded-sm focus:outline-none focus:border-[#1E3A5F]"
                />
                <p className="mt-1 text-[11px] text-[#6B7280]">
                  Used to validate student sign-ups on this portal.
                </p>
              </div>
            </div>
          </div>

          {/* Branding */}
          <div className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#1C2024]">
              <Palette className="w-4 h-4 text-[#1E3A5F]" aria-hidden="true" />
              <span>Branding &amp; Logo</span>
            </div>

            <div>
              <label className="block text-sm font-medium text-[#1C2024] mb-2">
                Primary color
              </label>
              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  type="color"
                  aria-label="Pick primary brand color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="w-10 h-9 p-0.5 bg-white border border-[#C9C6BE] rounded-sm cursor-pointer"
                />
                <input
                  type="text"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  maxLength={7}
                  className="w-24 px-2.5 py-1.5 text-xs font-mono bg-white border border-[#C9C6BE] rounded-sm"
                />
                <div className="flex flex-wrap gap-1.5">
                  {COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset.hex}
                      type="button"
                      onClick={() => setPrimaryColor(preset.hex)}
                      className="px-2 py-1 text-[11px] border border-[#DCD9D0] rounded-sm inline-flex items-center gap-1.5 bg-[#FAF9F7] hover:bg-white"
                    >
                      <span
                        className="w-3 h-3 rounded-sm"
                        style={{ backgroundColor: preset.hex }}
                      />
                      <span>{preset.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-[#1C2024] mb-1">
                Institution logo (optional)
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <label className="px-3.5 py-2 text-xs font-medium bg-[#FAF9F7] hover:bg-[#EEF3F8] border border-dashed border-[#C9C6BE] rounded-sm cursor-pointer inline-flex items-center gap-2 shrink-0">
                  <Upload className="w-3.5 h-3.5 text-[#1E3A5F]" aria-hidden="true" />
                  <span>{logoUploading ? 'Uploading...' : 'Upload image'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleLogoUpload}
                    className="sr-only"
                  />
                </label>
                <input
                  type="url"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder="Or paste HTTPS logo URL (optional)"
                  className="flex-1 px-3 py-2 text-xs bg-white border border-[#C9C6BE] rounded-sm focus:outline-none focus:border-[#1E3A5F]"
                />
              </div>
            </div>
          </div>

          {/* Document Types */}
          <div className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#1C2024]">
              <FileText className="w-4 h-4 text-[#1E3A5F]" aria-hidden="true" />
              <span>Offered Document Types</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {Array.from(new Set([...DEFAULT_DOC_TYPE_OPTIONS, ...selectedDocs])).map(
                (dt) => {
                  const checked = selectedDocs.includes(dt);
                  return (
                    <label
                      key={dt}
                      className={`px-3 py-2 rounded-sm border text-xs font-medium flex items-center gap-2 cursor-pointer transition-colors ${
                        checked
                          ? 'bg-[#EEF3F8] border-[#1E3A5F]/40 text-[#1C2024]'
                          : 'bg-white border-[#E2E0DA] text-[#555E68]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleDocType(dt)}
                        className="sr-only"
                      />
                      <span
                        className={`w-4 h-4 rounded-sm border flex items-center justify-center shrink-0 ${
                          checked
                            ? 'bg-[#1E3A5F] border-[#1E3A5F] text-white'
                            : 'bg-white border-[#C9C6BE]'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" aria-hidden="true" />}
                      </span>
                      <span>{dt}</span>
                    </label>
                  );
                }
              )}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={customDocInput}
                onChange={(e) => setCustomDocInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomDoc();
                  }
                }}
                placeholder="Add custom document type (e.g., CAV, Transfer Credentials)"
                className="flex-1 px-3 py-1.5 text-xs bg-white border border-[#C9C6BE] rounded-sm focus:outline-none focus:border-[#1E3A5F]"
              />
              <button
                type="button"
                onClick={handleAddCustomDoc}
                className="px-3 py-1.5 text-xs font-medium bg-white hover:bg-[#F7F6F3] text-[#1E3A5F] border border-[#1E3A5F]/40 rounded-sm inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Add
              </button>
            </div>
          </div>

          <div className="px-5 sm:px-6 py-4 bg-[#FAF9F7] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span className="text-xs text-[#6B7280]">
              Redirects straight to your live branded portal after creation.
            </span>
            <button
              type="submit"
              disabled={submitting || logoUploading}
              style={{ backgroundColor: primaryColor }}
              className="px-5 py-2.5 text-white text-sm font-medium rounded-md inline-flex items-center justify-center gap-2 disabled:opacity-50 transition-opacity"
            >
              <span>{submitting ? 'Creating portal...' : 'Launch Institution Portal'}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </form>

        {/* Demo isolation links */}
        <div className="bg-white border border-[#DCD9D0] rounded-sm p-4 space-y-2.5">
          <div className="text-xs font-semibold text-[#1C2024]">
            Seeded Demo Institutions (Multi-Tenant Isolation)
          </div>
          <div className="flex flex-wrap gap-2">
            {Object.values(SEED_INSTITUTIONS).map((inst) => (
              <button
                key={inst.slug}
                type="button"
                onClick={() => onNavigate(`/${inst.slug}/login`)}
                className="px-3 py-1.5 text-xs font-medium bg-[#FAF9F7] hover:bg-[#EEF3F8] border border-[#DCD9D0] rounded-sm inline-flex items-center gap-2"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: inst.primaryColor }}
                />
                <span>{inst.name}</span>
                <span className="font-mono text-[11px] text-[#6B7280]">
                  /{inst.slug}
                </span>
              </button>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
