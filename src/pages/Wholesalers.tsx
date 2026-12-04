import React, { useState, useEffect, useMemo } from 'react';
import { dataService } from '../lib/dataService';
import type { Wholesaler } from '../types';
import toast from 'react-hot-toast';
import {
  Search,
  Trash2,
  Phone,
  MessageCircle,
  Copy,
  ChevronLeft,
  ChevronRight,
  Languages,
  Loader2,
  Check,
  FileText,
  FileDown,
  Edit2,
  Package,
  X,
  User,
  MapPinned,
  MessageSquareText
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { BulkSmsModal, type SmsRecipient } from '../components/BulkSmsModal';
import {
  SUPPORTED_LANGUAGES,
  UI_STRINGS,
  translateBatch,
  translateSynchronous,
  hasTargetScript,
  type SupportedLanguage
} from '../lib/translationService';
import { downloadShopRecordsPdf } from '../lib/pdfGenerator';
import { downloadShopRecordsWord, isRawUuidOrId } from '../lib/wordGenerator';
import clsx from 'clsx';

export const Wholesalers = () => {
  const [wholesalers, setWholesalers] = useState<Wholesaler[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingWholesaler, setDeletingWholesaler] = useState<Wholesaler | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [editingWholesaler, setEditingWholesaler] = useState<Wholesaler | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    wholesaler_name: '',
    mobile_number: '',
    location_text: '',
    contact_person: '',
    full_address: '',
    notes: ''
  });

  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [isDownloadingWord, setIsDownloadingWord] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isBulkSmsOpen, setIsBulkSmsOpen] = useState(false);

  // Language state - synced with Records (defaults to Kannada 'kn')
  const [selectedLang, setSelectedLang] = useState<SupportedLanguage>(() => {
    const saved = localStorage.getItem('shop_records_language');
    if (saved === 'kn' || saved === 'hi' || saved === 'en') return saved;
    return 'kn';
  });

  const [translationMap, setTranslationMap] = useState<Record<string, string>>({});
  const [isTranslating, setIsTranslating] = useState(false);

  // Filtering and sorting
  const [searchTerm, setSearchTerm] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [sortField, setSortField] = useState<'location' | 'wholesaler_name'>('location');

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 20;

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const data = await dataService.getWholesalers();
      setWholesalers(data);
    } catch {
      toast.error('Failed to load wholesalers');
    } finally {
      setLoading(false);
    }
  };

  // Trigger translation when language or wholesalers change
  useEffect(() => {
    localStorage.setItem('shop_records_language', selectedLang);

    if (selectedLang === 'en') {
      setTranslationMap({});
      return;
    }

    const immediateMap: Record<string, string> = {};
    wholesalers.forEach((w) => {
      if (w.wholesaler_name) {
        immediateMap[w.wholesaler_name.trim()] = translateSynchronous(w.wholesaler_name.trim(), selectedLang);
      }
      if (w.location_text) {
        immediateMap[w.location_text.trim()] = translateSynchronous(w.location_text.trim(), selectedLang);
      }
      if (w.contact_person) {
        immediateMap[w.contact_person.trim()] = translateSynchronous(w.contact_person.trim(), selectedLang);
      }
    });

    setTranslationMap(prev => ({ ...immediateMap, ...prev }));

    const translateData = async () => {
      setIsTranslating(true);
      try {
        const textSet = new Set<string>();
        wholesalers.forEach((w) => {
          if (w.wholesaler_name) textSet.add(w.wholesaler_name.trim());
          if (w.location_text) textSet.add(w.location_text.trim());
          if (w.contact_person) textSet.add(w.contact_person.trim());
        });

        const list = Array.from(textSet).filter(Boolean);
        if (list.length > 0) {
          const map = await translateBatch(list, selectedLang);
          setTranslationMap(prev => ({ ...prev, ...map }));
        }
      } catch (err) {
        console.error('Translation error:', err);
      } finally {
        setIsTranslating(false);
      }
    };

    translateData();
  }, [selectedLang, wholesalers]);

  // Translate helper
  const t = (text?: string | null): string => {
    if (!text) return '';
    if (selectedLang === 'en') return text;
    const clean = text.trim();
    if (translationMap[clean] && hasTargetScript(translationMap[clean], selectedLang)) {
      return translationMap[clean];
    }
    return translateSynchronous(clean, selectedLang);
  };

  const ui = UI_STRINGS[selectedLang];

  const handleLanguageChange = (langCode: SupportedLanguage) => {
    setSelectedLang(langCode);
    localStorage.setItem('shop_records_language', langCode);

    if (langCode === 'en') {
      setTranslationMap({});
    } else {
      const immediateMap: Record<string, string> = {};
      wholesalers.forEach((w) => {
        if (w.wholesaler_name) {
          immediateMap[w.wholesaler_name.trim()] = translateSynchronous(w.wholesaler_name.trim(), langCode);
        }
        if (w.location_text) {
          immediateMap[w.location_text.trim()] = translateSynchronous(w.location_text.trim(), langCode);
        }
      });
      setTranslationMap(immediateMap);
    }

    const langNames: Record<SupportedLanguage, string> = {
      kn: 'ಕನ್ನಡ (Kannada)',
      hi: 'हिंदी (Hindi)',
      en: 'English'
    };
    toast.success(`Language switched to ${langNames[langCode]}`);
  };

  const confirmDeleteWholesaler = async (password: string) => {
    if (!deletingWholesaler) return;
    if (password !== '151571') {
      toast.error('Incorrect deletion password! Cannot delete contact.');
      return;
    }
    setIsDeleting(true);
    try {
      await dataService.deleteWholesaler(deletingWholesaler.id, password);
      toast.success(
        selectedLang === 'kn'
          ? 'ಹೋಲ್‌ಸೇಲರ್ ಅನ್ನು ಯಶಸ್ವಿಯಾಗಿ ಅಳಿಸಲಾಗಿದೆ'
          : selectedLang === 'hi'
          ? 'होलसेलर सफलतापूर्वक हटाया गया'
          : 'Wholesaler deleted successfully'
      );
      setDeletingWholesaler(null);
      await fetchData();
    } catch (error: any) {
      toast.error(error.message || 'Failed to delete wholesaler');
    } finally {
      setIsDeleting(false);
    }
  };

  const openEditModal = (w: Wholesaler) => {
    setEditingWholesaler(w);
    setEditError(null);
    setEditForm({
      wholesaler_name: w.wholesaler_name || '',
      mobile_number: w.mobile_number || '',
      location_text: w.location_text || '',
      contact_person: w.contact_person || '',
      full_address: w.full_address || '',
      notes: w.notes || ''
    });
  };

  const handleSaveWholesaler = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingWholesaler) return;

    const trimmedName = editForm.wholesaler_name.trim();
    const trimmedMobile = editForm.mobile_number.trim();
    const trimmedLocation = editForm.location_text.trim();

    if (!trimmedName) {
      setEditError('Please enter the wholesaler name');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(trimmedMobile)) {
      setEditError('Please enter a valid 10-digit Indian mobile number');
      return;
    }
    if (!trimmedLocation) {
      setEditError('Please enter the location');
      return;
    }

    setIsUpdating(true);
    setEditError(null);
    try {
      const updated = await dataService.updateWholesaler(editingWholesaler.id, {
        wholesaler_name: trimmedName,
        mobile_number: trimmedMobile,
        location_text: trimmedLocation,
        contact_person: editForm.contact_person.trim(),
        full_address: editForm.full_address.trim(),
        notes: editForm.notes.trim()
      });

      setWholesalers(prev => prev.map(w => (w.id === updated.id ? updated : w)));

      if (selectedLang !== 'en') {
        setTranslationMap(prev => ({
          ...prev,
          [updated.wholesaler_name.trim()]: translateSynchronous(updated.wholesaler_name, selectedLang),
          [updated.location_text.trim()]: translateSynchronous(updated.location_text, selectedLang)
        }));
      }

      toast.success(
        selectedLang === 'kn'
          ? 'ಹೋಲ್‌ಸೇಲರ್ ವಿವರಗಳನ್ನು ನವೀಕರಿಸಲಾಗಿದೆ!'
          : selectedLang === 'hi'
          ? 'होलसेलर विवरण अपडेट हो गए!'
          : 'Wholesaler updated successfully!'
      );
      setEditingWholesaler(null);
    } catch (error: any) {
      const msg = error.message || 'Failed to update wholesaler';
      setEditError(msg);
      toast.error(msg);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success(ui.numberCopied);
  };

  // Unique written locations for filter dropdown
  const uniqueLocations = useMemo(() => {
    const map = new Map<string, string>();
    wholesalers.forEach((w) => {
      const clean = (w.location_text || '').trim();
      if (clean && !map.has(clean.toLowerCase())) {
        map.set(clean.toLowerCase(), clean);
      }
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [wholesalers]);

  const filteredAndSortedWholesalers = useMemo(() => {
    return wholesalers
      .filter((w) => {
        const originalName = (w.wholesaler_name || '').toLowerCase();
        const translatedName = t(w.wholesaler_name).toLowerCase();
        const originalLoc = (w.location_text || '').toLowerCase();
        const translatedLoc = t(w.location_text).toLowerCase();
        const term = searchTerm.toLowerCase();

        const matchesSearch =
          originalName.includes(term) ||
          translatedName.includes(term) ||
          w.mobile_number.includes(term) ||
          originalLoc.includes(term) ||
          translatedLoc.includes(term);

        const matchesLocation = locationFilter
          ? (w.location_text || '').trim().toLowerCase() === locationFilter.toLowerCase()
          : true;

        return matchesSearch && matchesLocation;
      })
      .sort((a, b) => {
        if (sortField === 'location') {
          const locA = t(a.location_text);
          const locB = t(b.location_text);
          const compLoc = locA.localeCompare(locB);
          if (compLoc !== 0) return compLoc;
          return t(a.wholesaler_name).localeCompare(t(b.wholesaler_name));
        }
        return t(a.wholesaler_name).localeCompare(t(b.wholesaler_name));
      });
  }, [wholesalers, searchTerm, locationFilter, sortField, selectedLang, translationMap]);

  const buildExportRows = () =>
    filteredAndSortedWholesalers.map((w, index) => {
      const cleanName = isRawUuidOrId(w.wholesaler_name)
        ? `Wholesaler #${index + 1}`
        : w.wholesaler_name;
      const cleanLoc = isRawUuidOrId(w.location_text) ? 'General' : w.location_text;

      return {
        slNo: index + 1,
        shopName: t(cleanName),
        mobileNumber: w.mobile_number,
        location: t(cleanLoc) || '-'
      };
    });

  const getExportMeta = (rowCount: number) => {
    const headers = {
      slNo: ui.slNo,
      shopName:
        selectedLang === 'kn'
          ? 'ಹೋಲ್‌ಸೇಲರ್ ಹೆಸರು (Wholesaler)'
          : selectedLang === 'hi'
          ? 'होलसेलर का नाम (Wholesaler)'
          : 'Wholesaler Name',
      mobileNumber:
        selectedLang === 'kn'
          ? 'ಮೊಬೈಲ್ ಸಂಖ್ಯೆ (Mobile)'
          : selectedLang === 'hi'
          ? 'मोबाइल नंबर (Mobile)'
          : 'Mobile Number',
      location:
        selectedLang === 'kn'
          ? 'ಸ್ಥಳ (Location)'
          : selectedLang === 'hi'
          ? 'स्थान (Location)'
          : 'Location'
    };

    const title =
      selectedLang === 'kn'
        ? 'ಹೋಲ್‌ಸೇಲರ್ ಸಂಪರ್ಕ ದಾಖಲೆಗಳು (Wholesaler Records)'
        : selectedLang === 'hi'
        ? 'होलसेलर संपर्क रिकॉर्ड्स (Wholesaler Records)'
        : 'Wholesaler Contact Records';

    const subtitle =
      selectedLang === 'kn'
        ? `ಒಟ್ಟು ದಾಖಲೆಗಳು: ${rowCount} | ರಚಿಸಿದ ದಿನಾಂಕ: ${new Date().toLocaleDateString()}`
        : selectedLang === 'hi'
        ? `कुल रिकॉर्ड्स: ${rowCount} | दिनांक: ${new Date().toLocaleDateString()}`
        : `Total Wholesalers: ${rowCount} | Date: ${new Date().toLocaleDateString()}`;

    return { headers, title, subtitle };
  };

  const exportToPdf = async () => {
    setIsDownloadingPdf(true);
    const toastId = toast.loading('Generating PDF...');
    try {
      const rows = buildExportRows();
      const { headers, title, subtitle } = getExportMeta(rows.length);

      await downloadShopRecordsPdf({
        title,
        subtitle,
        headers,
        rows,
        filename: `Wholesaler_Records_${selectedLang.toUpperCase()}.pdf`,
        includeBoxes: false
      });

      toast.success('PDF downloaded successfully!', { id: toastId });
    } catch (err) {
      console.error('PDF generation error:', err);
      toast.error('Failed to generate PDF', { id: toastId });
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const exportToWord = async () => {
    setIsDownloadingWord(true);
    const toastId = toast.loading('Generating Word document...');
    try {
      const rows = buildExportRows();
      const { headers, title, subtitle } = getExportMeta(rows.length);

      await downloadShopRecordsWord({
        title,
        subtitle,
        headers,
        rows,
        filename: `Wholesaler_Records_${selectedLang.toUpperCase()}.docx`,
        includeBoxes: false
      });

      toast.success('Word file downloaded successfully!', { id: toastId });
    } catch (err) {
      console.error('Word generation error:', err);
      toast.error('Failed to generate Word file', { id: toastId });
    } finally {
      setIsDownloadingWord(false);
    }
  };

  // Pagination logic
  const totalPages = Math.ceil(filteredAndSortedWholesalers.length / itemsPerPage);
  const safePage = totalPages > 0 ? Math.min(currentPage, totalPages) : 1;
  const currentWholesalers = filteredAndSortedWholesalers.slice(
    (safePage - 1) * itemsPerPage,
    safePage * itemsPerPage
  );

  const selectedSet = new Set(selectedIds);
  const allFilteredSelected =
    filteredAndSortedWholesalers.length > 0 &&
    filteredAndSortedWholesalers.every(w => selectedSet.has(w.id));

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      const visibleIds = new Set(filteredAndSortedWholesalers.map(w => w.id));
      setSelectedIds(prev => prev.filter(id => !visibleIds.has(id)));
    } else {
      setSelectedIds(prev =>
        Array.from(new Set([...prev, ...filteredAndSortedWholesalers.map(w => w.id)]))
      );
    }
  };

  const toggleSelectRow = (id: string) => {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const smsRecipients: SmsRecipient[] = filteredAndSortedWholesalers.map((w) => ({
    id: w.id,
    name: t(w.wholesaler_name) || w.wholesaler_name,
    subLabel: t(w.location_text) || w.location_text,
    mobileNumber: w.mobile_number
  }));

  const pageHeading =
    selectedLang === 'kn'
      ? 'ಹೋಲ್‌ಸೇಲರ್ ದಾಖಲೆಗಳು'
      : selectedLang === 'hi'
      ? 'होलसेलर रिकॉर्ड्स'
      : 'Wholesaler Records';

  const countDescription =
    selectedLang === 'kn'
      ? `${wholesalers.length} ಒಟ್ಟು ಹೋಲ್‌ಸೇಲರ್‌ಗಳಲ್ಲಿ ${filteredAndSortedWholesalers.length} ಅನ್ನು ತೋರಿಸಲಾಗುತ್ತಿದೆ`
      : selectedLang === 'hi'
      ? `कुल ${wholesalers.length} होलसेलरों में से ${filteredAndSortedWholesalers.length} दिखाए जा रहे हैं`
      : `Showing ${filteredAndSortedWholesalers.length} of ${wholesalers.length} total wholesalers`;

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200">
      {/* Header and Language Bar */}
      <div className="p-6 border-b border-slate-200">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 gap-4">
          <div>
            <div className="flex items-center space-x-3 flex-wrap gap-y-2">
              <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
                <Package className="w-5 h-5" />
              </div>
              <h2 className="text-2xl font-bold text-slate-900">{pageHeading}</h2>
              {isTranslating ? (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200">
                  <Loader2 className="w-3 h-3 mr-1.5 animate-spin text-amber-600" />
                  {ui.translating}
                </span>
              ) : selectedLang === 'kn' ? (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-red-50 text-red-700 border border-red-200">
                  <span className="w-2 h-2 mr-1.5 bg-red-500 rounded-full"></span>
                  ಕನ್ನಡ ಮೋಡ್ (Kannada Active)
                </span>
              ) : selectedLang === 'hi' ? (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-orange-50 text-orange-700 border border-orange-200">
                  <span className="w-2 h-2 mr-1.5 bg-orange-500 rounded-full"></span>
                  हिंदी मोड (Hindi Active)
                </span>
              ) : (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
                  <span className="w-2 h-2 mr-1.5 bg-blue-500 rounded-full"></span>
                  English Mode
                </span>
              )}
            </div>
            <p className="text-sm text-slate-500 mt-1">{countDescription}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto justify-between lg:justify-end">
            {/* Interactive Multilingual Selector */}
            <div className="inline-flex items-center p-1.5 bg-slate-100 rounded-xl border border-slate-200 shadow-sm">
              <div className="flex items-center pl-2 pr-1 text-xs font-bold text-slate-600">
                <Languages className="w-4 h-4 mr-1.5 text-blue-600" />
                <span className="hidden sm:inline mr-1">{ui.language}:</span>
              </div>
              <div className="flex items-center space-x-1">
                {SUPPORTED_LANGUAGES.map((lang) => {
                  const isActive = selectedLang === lang.code;
                  return (
                    <button
                      key={lang.code}
                      onClick={() => handleLanguageChange(lang.code)}
                      className={clsx(
                        'px-3 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center space-x-1.5 cursor-pointer',
                        isActive
                          ? 'bg-blue-600 text-white shadow font-bold'
                          : 'text-slate-700 hover:text-slate-900 hover:bg-slate-200/80'
                      )}
                      title={`Convert Wholesaler Name and Locations to ${lang.label} (${lang.nativeLabel})`}
                    >
                      <span>{lang.flag}</span>
                      <span>{lang.nativeLabel}</span>
                      {isActive && <Check className="w-3 h-3 ml-0.5" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Download PDF Button */}
            <button
              onClick={exportToPdf}
              disabled={isDownloadingPdf}
              className="flex items-center px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors shadow-sm text-sm font-semibold cursor-pointer"
              title="Download simple bordered data table as PDF"
            >
              {isDownloadingPdf ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <FileText className="w-4 h-4 mr-2" />
              )}
              {ui.downloadPdf}
            </button>

            {/* Download Word Button */}
            <button
              onClick={exportToWord}
              disabled={isDownloadingWord}
              className="flex items-center px-4 py-2 bg-blue-700 text-white rounded-lg hover:bg-blue-800 disabled:opacity-50 transition-colors shadow-sm text-sm font-semibold cursor-pointer"
              title="Download simple bordered data table as Word (.docx)"
            >
              {isDownloadingWord ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <FileDown className="w-4 h-4 mr-2" />
              )}
              {ui.downloadWord}
            </button>

            {/* Bulk SMS Button */}
            <button
              type="button"
              onClick={() => {
                if (filteredAndSortedWholesalers.length === 0) {
                  toast.error('No wholesalers available to message');
                  return;
                }
                setIsBulkSmsOpen(true);
              }}
              className="flex items-center px-4 py-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700 transition-colors shadow-sm text-sm font-semibold cursor-pointer"
              title="Send Bulk SMS to selected or all filtered wholesalers"
            >
              <MessageSquareText className="w-4 h-4 mr-2" />
              <span>
                {ui.bulkSms}
                {selectedIds.length > 0 ? ` (${selectedIds.length})` : ''}
              </span>
            </button>
          </div>
        </div>

        {/* Filter bar */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="md:col-span-2 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-5 h-5" />
            <input
              type="text"
              placeholder={ui.searchPlaceholder}
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="pl-10 w-full rounded-lg border-slate-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 p-2.5 border text-sm"
            />
          </div>

          <div>
            <select
              value={locationFilter}
              onChange={(e) => {
                setLocationFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full rounded-lg border-slate-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 p-2.5 border bg-white text-sm"
            >
              <option value="">{ui.allLocations}</option>
              {uniqueLocations.map((loc) => (
                <option key={loc} value={loc}>
                  {t(loc)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <select
              value={sortField}
              onChange={(e) => setSortField(e.target.value as 'location' | 'wholesaler_name')}
              className="w-full rounded-lg border-slate-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 p-2.5 border bg-white text-sm"
            >
              <option value="location">{ui.sortByLocation}</option>
              <option value="wholesaler_name">{ui.sortByName}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Multilingual Table with Bookman Old Style & Dark Black Font */}
      <div
        className="overflow-x-auto scrollbar-hide"
        style={{ fontFamily: "'Bookman Old Style', 'Bookman', 'URW Bookman', serif", color: '#000000' }}
      >
        <table className="min-w-full divide-y divide-black text-black">
          <thead className="bg-slate-100">
            <tr>
              <th scope="col" className="pl-5 pr-2 py-3.5 text-left w-10">
                <input
                  type="checkbox"
                  checked={allFilteredSelected}
                  onChange={toggleSelectAll}
                  className="h-4 w-4 rounded border-slate-400 text-teal-600 focus:ring-teal-500 cursor-pointer"
                  title="Select all filtered wholesalers for Bulk SMS"
                />
              </th>
              <th scope="col" className="px-6 py-3.5 text-left text-xs font-bold text-black uppercase tracking-wider">
                {ui.slNo}
              </th>
              <th scope="col" className="px-6 py-3.5 text-left text-xs font-bold text-black uppercase tracking-wider">
                {selectedLang === 'kn'
                  ? 'ಹೋಲ್‌ಸೇಲರ್ ಹೆಸರು (Wholesaler)'
                  : selectedLang === 'hi'
                  ? 'होलसेलर का नाम (Wholesaler)'
                  : 'Wholesaler Name'}
              </th>
              <th scope="col" className="px-6 py-3.5 text-left text-xs font-bold text-black uppercase tracking-wider">
                {selectedLang === 'kn'
                  ? 'ಮೊಬೈಲ್ ಸಂಖ್ಯೆ (Mobile)'
                  : selectedLang === 'hi'
                  ? 'मोबाइल नंबर (Mobile)'
                  : 'Mobile Number'}
              </th>
              <th scope="col" className="px-6 py-3.5 text-left text-xs font-bold text-black uppercase tracking-wider">
                {selectedLang === 'kn'
                  ? 'ಸ್ಥಳ (Location)'
                  : selectedLang === 'hi'
                  ? 'स्थान (Location)'
                  : 'Location'}
              </th>
              <th scope="col" className="px-6 py-3.5 text-right text-xs font-bold text-black uppercase tracking-wider">
                {ui.actions}
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-slate-200">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-6 py-12 text-center text-black">
                  <div className="flex items-center justify-center space-x-2">
                    <Loader2 className="w-5 h-5 animate-spin text-black" />
                    <span>{ui.loading}</span>
                  </div>
                </td>
              </tr>
            ) : currentWholesalers.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-6 py-12 text-center text-black text-sm">
                  {selectedLang === 'kn'
                    ? 'ಯಾವುದೇ ಹೋಲ್‌ಸೇಲರ್ ದಾಖಲೆಗಳು ಕಂಡುಬಂದಿಲ್ಲ.'
                    : selectedLang === 'hi'
                    ? 'कोई होलसेलर रिकॉर्ड नहीं मिला।'
                    : 'No wholesalers found matching your criteria.'}
                </td>
              </tr>
            ) : (
              currentWholesalers.map((w, index) => {
                const translatedName = t(w.wholesaler_name);
                const translatedLocation = t(w.location_text);

                return (
                  <tr key={w.id} className="hover:bg-slate-100/60 transition-colors">
                    <td className="pl-5 pr-2 py-4 whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={selectedSet.has(w.id)}
                        onChange={() => toggleSelectRow(w.id)}
                        className="h-4 w-4 rounded border-slate-400 text-teal-600 focus:ring-teal-500 cursor-pointer"
                        aria-label={`Select ${w.wholesaler_name}`}
                      />
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-black font-semibold">
                      {(safePage - 1) * itemsPerPage + index + 1}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="font-bold text-black text-base">
                        {translatedName}
                      </div>
                      {selectedLang !== 'en' && translatedName !== w.wholesaler_name && (
                        <div className="text-xs text-black/70 font-normal mt-0.5">
                          {w.wholesaler_name}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center space-x-2">
                        <span className="text-sm font-bold text-black tracking-wider">
                          {w.mobile_number}
                        </span>
                        <button
                          onClick={() => handleCopy(w.mobile_number)}
                          className="text-black/60 hover:text-black p-1 hover:bg-slate-200 rounded transition-colors cursor-pointer"
                          title={ui.copyNumber}
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex flex-col items-start">
                        <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-slate-200 text-black border border-black/30 shadow-xs">
                          {translatedLocation || '-'}
                        </span>
                        {selectedLang !== 'en' && translatedLocation !== w.location_text && (
                          <span className="text-xs text-black/70 mt-1 pl-1 font-normal">
                            {w.location_text}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <div className="flex items-center justify-end space-x-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(w)}
                          className="p-1.5 text-amber-600 hover:text-amber-800 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
                          title="Edit Wholesaler"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <a
                          href={`tel:${w.mobile_number}`}
                          className="p-1.5 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-lg transition-colors"
                          title={ui.call}
                        >
                          <Phone className="w-4 h-4" />
                        </a>
                        <a
                          href={`https://wa.me/91${w.mobile_number}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 rounded-lg transition-colors"
                          title={ui.whatsapp}
                        >
                          <MessageCircle className="w-4 h-4" />
                        </a>
                        <button
                          type="button"
                          onClick={() => setDeletingWholesaler(w)}
                          className="p-1.5 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                          title="Delete Wholesaler"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-between">
          <div className="text-sm text-slate-500">
            {ui.pagination(
              (safePage - 1) * itemsPerPage + 1,
              Math.min(safePage * itemsPerPage, filteredAndSortedWholesalers.length),
              filteredAndSortedWholesalers.length
            )}
          </div>
          <div className="flex space-x-2">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={safePage === 1}
              className="px-3 py-1.5 border border-slate-300 rounded-lg text-sm disabled:opacity-50 hover:bg-slate-50 flex items-center cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4 mr-1" />
            </button>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage === totalPages}
              className="px-3 py-1.5 border border-slate-300 rounded-lg text-sm disabled:opacity-50 hover:bg-slate-50 flex items-center cursor-pointer"
            >
              <ChevronRight className="w-4 h-4 ml-1" />
            </button>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(deletingWholesaler)}
        title="Delete Wholesaler"
        message={ui.deleteConfirmMsg(
          t(deletingWholesaler?.wholesaler_name),
          deletingWholesaler?.mobile_number || ''
        )}
        confirmText={ui.deleteButton}
        cancelText={ui.cancel}
        loadingText={ui.loading}
        isLoading={isDeleting}
        onCancel={() => setDeletingWholesaler(null)}
        onConfirm={confirmDeleteWholesaler}
      />

      {/* Edit Wholesaler Modal */}
      {editingWholesaler && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isUpdating) setEditingWholesaler(null);
          }}
        >
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-5">
              <div className="flex items-center space-x-3">
                <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
                  <Package className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Edit Wholesaler Details</h3>
                  <p className="text-xs text-slate-500">
                    Update wholesaler name, mobile number, or location
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isUpdating}
                onClick={() => setEditingWholesaler(null)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
                {editError}
              </div>
            )}

            <form onSubmit={handleSaveWholesaler} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Wholesaler Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={editForm.wholesaler_name}
                  onChange={(e) => setEditForm(prev => ({ ...prev, wholesaler_name: e.target.value }))}
                  className="w-full rounded-lg border-slate-300 shadow-xs focus:border-blue-500 focus:ring-2 focus:ring-blue-100 p-2.5 border text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  {ui.mobileNumber} <span className="text-red-500">*</span>
                </label>
                <div className="flex rounded-lg shadow-xs">
                  <span className="inline-flex items-center rounded-l-lg border border-r-0 border-slate-300 bg-slate-50 px-3 text-slate-500 font-semibold text-sm">
                    +91
                  </span>
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    value={editForm.mobile_number}
                    onChange={(e) => setEditForm(prev => ({ ...prev, mobile_number: e.target.value }))}
                    className="w-full min-w-0 flex-1 rounded-none rounded-r-lg border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 p-2.5 border text-sm font-medium tracking-wide"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  {ui.location} <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={editForm.location_text}
                  onChange={(e) => setEditForm(prev => ({ ...prev, location_text: e.target.value }))}
                  className="w-full rounded-lg border-slate-300 shadow-xs focus:border-blue-500 focus:ring-2 focus:ring-blue-100 p-2.5 border text-sm"
                  placeholder="Write wholesaler location"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1 flex items-center">
                    <User className="w-3.5 h-3.5 mr-1.5 text-slate-400" />
                    Contact Person
                  </label>
                  <input
                    type="text"
                    value={editForm.contact_person}
                    onChange={(e) => setEditForm(prev => ({ ...prev, contact_person: e.target.value }))}
                    className="w-full rounded-lg border-slate-300 p-2 border text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1 flex items-center">
                    <MapPinned className="w-3.5 h-3.5 mr-1.5 text-slate-400" />
                    Full Address
                  </label>
                  <input
                    type="text"
                    value={editForm.full_address}
                    onChange={(e) => setEditForm(prev => ({ ...prev, full_address: e.target.value }))}
                    className="w-full rounded-lg border-slate-300 p-2 border text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1 flex items-center">
                  <FileText className="w-3.5 h-3.5 mr-1.5 text-slate-400" />
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={editForm.notes}
                  onChange={(e) => setEditForm(prev => ({ ...prev, notes: e.target.value }))}
                  className="w-full rounded-lg border-slate-300 p-2 border text-sm"
                />
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-end space-x-3">
                <button
                  type="button"
                  disabled={isUpdating}
                  onClick={() => setEditingWholesaler(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  {ui.cancel}
                </button>
                <button
                  type="submit"
                  disabled={isUpdating}
                  className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors shadow-sm flex items-center cursor-pointer disabled:opacity-50"
                >
                  {isUpdating ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      {ui.saving}
                    </>
                  ) : (
                    ui.saveChanges
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isBulkSmsOpen && (
        <BulkSmsModal
          title={`${ui.bulkSms} — ${pageHeading}`}
          recipients={smsRecipients}
          initialSelectedIds={selectedIds}
          onClose={() => setIsBulkSmsOpen(false)}
        />
      )}
    </div>
  );
};
