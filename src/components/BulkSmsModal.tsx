import React, { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import {
  X,
  MessageSquareText,
  Send,
  Copy,
  Check,
  Users,
  CheckSquare,
  Square
} from 'lucide-react';

export interface SmsRecipient {
  id: string;
  name: string;
  subLabel?: string;
  mobileNumber: string;
}

interface BulkSmsModalProps {
  title: string;
  recipients: SmsRecipient[];
  initialSelectedIds: string[];
  onClose: () => void;
}

const QUICK_TEMPLATES = [
  {
    label: 'Order Inquiry',
    text: 'Namaste, please let us know if you need any stock or order today.'
  },
  {
    label: 'New Stock',
    text: 'Namaste, fresh stock has arrived. Please contact us for today rates.'
  },
  {
    label: 'Payment Reminder',
    text: 'Namaste, gentle reminder regarding your pending balance. Thank you.'
  }
];

function formatPhoneWithCountry(mobile: string): string {
  const digits = mobile.replace(/\D/g, '');
  if (digits.length === 10) return `+91${digits}`;
  if (digits.startsWith('91') && digits.length === 12) return `+${digits}`;
  return mobile.startsWith('+') ? mobile : `+${digits}`;
}

function buildSmsUri(numbers: string[], body: string): string {
  const encodedBody = encodeURIComponent(body);
  const formatted = numbers.map(formatPhoneWithCountry).join(',');
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const isIOS = /iPhone|iPad|iPod/i.test(ua);

  if (isIOS && numbers.length > 1) {
    return body ? `sms:/open?addresses=${formatted}&body=${encodedBody}` : `sms:/open?addresses=${formatted}`;
  }
  return body ? `sms:${formatted}?body=${encodedBody}` : `sms:${formatted}`;
}

export const BulkSmsModal: React.FC<BulkSmsModalProps> = ({
  title,
  recipients,
  initialSelectedIds,
  onClose
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    if (initialSelectedIds.length > 0) {
      const validIds = new Set(recipients.map(r => r.id));
      const filtered = initialSelectedIds.filter(id => validIds.has(id));
      return filtered.length > 0 ? filtered : recipients.map(r => r.id);
    }
    return recipients.map(r => r.id);
  });
  const [message, setMessage] = useState('');
  const [recipientFilter, setRecipientFilter] = useState('');
  const [sentIds, setSentIds] = useState<string[]>([]);
  const [copiedNumbers, setCopiedNumbers] = useState(false);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const sentSet = useMemo(() => new Set(sentIds), [sentIds]);

  const selectedRecipients = useMemo(
    () => recipients.filter(r => selectedSet.has(r.id)),
    [recipients, selectedSet]
  );

  const visibleRecipients = useMemo(() => {
    const q = recipientFilter.trim().toLowerCase();
    if (!q) return recipients;
    return recipients.filter(
      r =>
        r.name.toLowerCase().includes(q) ||
        r.mobileNumber.includes(q) ||
        (r.subLabel || '').toLowerCase().includes(q)
    );
  }, [recipients, recipientFilter]);

  const toggleRecipient = (id: string) => {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const toggleAllVisible = () => {
    const visibleIds = visibleRecipients.map(r => r.id);
    const allVisibleSelected = visibleIds.length > 0 && visibleIds.every(id => selectedSet.has(id));
    if (allVisibleSelected) {
      const visibleSet = new Set(visibleIds);
      setSelectedIds(prev => prev.filter(id => !visibleSet.has(id)));
    } else {
      setSelectedIds(prev => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const isUnicode = /[^\u0000-\u007f]/.test(message);
  const perSmsLimit = isUnicode ? 70 : 160;
  const smsParts = message.length === 0 ? 0 : Math.ceil(message.length / perSmsLimit);

  const handleOpenBulkSms = () => {
    if (selectedRecipients.length === 0) {
      toast.error('Please select at least one contact');
      return;
    }
    if (!message.trim()) {
      toast.error('Please enter an SMS message');
      return;
    }

    const uri = buildSmsUri(
      selectedRecipients.map(r => r.mobileNumber),
      message.trim()
    );

    const link = document.createElement('a');
    link.href = uri;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    toast.success(`Opening SMS app for ${selectedRecipients.length} contact(s)`);
  };

  const handleCopyNumbers = () => {
    if (selectedRecipients.length === 0) {
      toast.error('No contacts selected');
      return;
    }
    const numbers = selectedRecipients.map(r => formatPhoneWithCountry(r.mobileNumber)).join(', ');
    navigator.clipboard.writeText(numbers);
    setCopiedNumbers(true);
    toast.success(`Copied ${selectedRecipients.length} number(s)`);
    setTimeout(() => setCopiedNumbers(false), 1800);
  };

  const handleCopyMessage = () => {
    if (!message.trim()) {
      toast.error('Enter a message first');
      return;
    }
    navigator.clipboard.writeText(message.trim());
    toast.success('Message copied!');
  };

  const markSent = (id: string) => {
    setSentIds(prev => (prev.includes(id) ? prev : [...prev, id]));
  };

  const allVisibleSelected =
    visibleRecipients.length > 0 && visibleRecipients.every(r => selectedSet.has(r.id));

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl border border-slate-200 max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-teal-50 text-teal-600 rounded-xl">
              <MessageSquareText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">{title}</h3>
              <p className="text-xs text-slate-500">
                {selectedRecipients.length} of {recipients.length} contact(s) selected
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto py-4 space-y-4 flex-1 pr-1">
          {/* Quick Templates */}
          <div>
            <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
              Quick Templates (Optional)
            </div>
            <div className="flex flex-wrap gap-2">
              {QUICK_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => setMessage(tpl.text)}
                  className="px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 hover:bg-teal-50 text-slate-700 hover:text-teal-700 border border-slate-200 hover:border-teal-200 transition-colors cursor-pointer"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>

          {/* Message Box */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                SMS Message *
              </label>
              <span className="text-[11px] text-slate-500">
                {message.length} chars • {smsParts} SMS {isUnicode ? '(Unicode)' : ''}
              </span>
            </div>
            <textarea
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write your SMS message here..."
              className="w-full rounded-xl border border-slate-300 p-3 text-sm focus:border-teal-500 focus:ring-2 focus:ring-teal-100 focus:outline-none"
            />
          </div>

          {/* Primary Action Buttons */}
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={handleOpenBulkSms}
              disabled={selectedRecipients.length === 0 || !message.trim()}
              className="flex-1 min-w-[200px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>Send Bulk SMS ({selectedRecipients.length})</span>
            </button>

            <button
              type="button"
              onClick={handleCopyNumbers}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold border border-slate-200 transition-colors cursor-pointer"
            >
              {copiedNumbers ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              <span>Copy Numbers</span>
            </button>

            <button
              type="button"
              onClick={handleCopyMessage}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold border border-slate-200 transition-colors cursor-pointer"
            >
              <Copy className="w-4 h-4" />
              <span>Copy Text</span>
            </button>
          </div>

          {/* Recipients Selection + Individual Quick Send */}
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-slate-50 px-3.5 py-2.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <button
                type="button"
                onClick={toggleAllVisible}
                className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 hover:text-slate-900 cursor-pointer"
              >
                {allVisibleSelected ? (
                  <CheckSquare className="w-4 h-4 text-teal-600" />
                ) : (
                  <Square className="w-4 h-4 text-slate-400" />
                )}
                <Users className="w-3.5 h-3.5 text-slate-500" />
                <span>
                  {allVisibleSelected ? 'Deselect All' : 'Select All'} ({visibleRecipients.length})
                </span>
              </button>

              <input
                type="text"
                value={recipientFilter}
                onChange={(e) => setRecipientFilter(e.target.value)}
                placeholder="Filter contacts..."
                className="px-2.5 py-1 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>

            <div className="max-h-52 overflow-y-auto divide-y divide-slate-100">
              {visibleRecipients.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-500">
                  No contacts match your filter.
                </div>
              ) : (
                visibleRecipients.map((r) => {
                  const isSelected = selectedSet.has(r.id);
                  const isSent = sentSet.has(r.id);
                  const singleUri = buildSmsUri([r.mobileNumber], message.trim());

                  return (
                    <div
                      key={r.id}
                      className="px-3.5 py-2 flex items-center justify-between gap-2 hover:bg-slate-50"
                    >
                      <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleRecipient(r.id)}
                          className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500 cursor-pointer"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 truncate">
                            {r.name}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {r.mobileNumber}
                            {r.subLabel ? ` • ${r.subLabel}` : ''}
                          </div>
                        </div>
                      </label>

                      <a
                        href={singleUri}
                        onClick={() => markSent(r.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap ${
                          isSent
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-white hover:bg-teal-50 text-teal-700 border-teal-200'
                        }`}
                        title={`Send SMS to ${r.name}`}
                      >
                        {isSent ? 'Opened ✓' : 'Send 1-to-1'}
                      </a>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <p className="text-[11px] text-slate-500">
            Note: Clicking <strong>Send Bulk SMS</strong> opens your phone&apos;s SMS app with all selected numbers and message pre-filled. You can also use <strong>Send 1-to-1</strong> if your carrier limits group SMS recipients.
          </p>
        </div>

        {/* Footer */}
        <div className="pt-3 border-t border-slate-100 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
