import React, { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { dataService } from '../lib/dataService';
import type { Location } from '../types';
import toast from 'react-hot-toast';
import { Store, Phone, MapPin, Package, CheckCircle2, ArrowRight } from 'lucide-react';

export const AddShop = () => {
  const [searchParams] = useSearchParams();
  const [locations, setLocations] = useState<Location[]>([]);
  const [loading, setLoading] = useState(false);

  // Optional type selector: defaults to 'shop' unless ?type=wholesaler is passed
  const [entryType, setEntryType] = useState<'shop' | 'wholesaler'>(() => {
    return searchParams.get('type') === 'wholesaler' ? 'wholesaler' : 'shop';
  });

  const [formData, setFormData] = useState({
    shop_name: '',
    mobile_number: '',
    location_id: '',
    location_text: ''
  });

  useEffect(() => {
    if (searchParams.get('type') === 'wholesaler') {
      setEntryType('wholesaler');
    }
  }, [searchParams]);

  useEffect(() => {
    const fetchLocations = async () => {
      try {
        const data = await dataService.getLocations();
        setLocations(data);
        const queryLoc = searchParams.get('location');
        if (queryLoc && data.some(l => l.id === queryLoc)) {
          setFormData(prev => ({ ...prev, location_id: queryLoc }));
        } else {
          const defaultLoc = data.find(l => l.is_default);
          if (defaultLoc) {
            setFormData(prev => ({ ...prev, location_id: defaultLoc.id }));
          }
        }
      } catch (err) {
        console.error('Failed to load locations', err);
      }
    };
    fetchLocations();
  }, [searchParams]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const validateMobileNumber = (number: string) => {
    const regex = /^[6-9]\d{9}$/;
    return regex.test(number);
  };

  const resetInputs = () => {
    const defaultLoc = locations.find(l => l.is_default);
    setFormData({
      shop_name: '',
      mobile_number: '',
      location_id: defaultLoc ? defaultLoc.id : '',
      location_text: ''
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const isWholesaler = entryType === 'wholesaler';

    if (!formData.shop_name.trim()) {
      toast.error(isWholesaler ? 'Please enter the wholesaler name' : 'Please enter the shop name');
      return;
    }

    if (!validateMobileNumber(formData.mobile_number)) {
      toast.error('Please enter a valid 10-digit Indian mobile number');
      return;
    }

    if (isWholesaler) {
      if (!formData.location_text.trim()) {
        toast.error('Please write the wholesaler location');
        return;
      }
    } else if (!formData.location_id) {
      toast.error('Please select a location');
      return;
    }

    setLoading(true);

    try {
      if (isWholesaler) {
        await dataService.saveWholesaler({
          wholesaler_name: formData.shop_name.trim(),
          mobile_number: formData.mobile_number.trim(),
          location_text: formData.location_text.trim()
        });
        toast.success('Wholesaler saved to Wholesalers page!');
      } else {
        await dataService.saveShop({
          shop_name: formData.shop_name.trim(),
          mobile_number: formData.mobile_number.trim(),
          location_id: formData.location_id
        });
        toast.success('Shop added successfully!');
      }

      resetInputs();
    } catch (error: any) {
      toast.error(error.message || (isWholesaler ? 'Failed to save wholesaler' : 'Failed to save shop'));
    } finally {
      setLoading(false);
    }
  };

  const handleClear = () => {
    setEntryType('shop');
    resetInputs();
  };

  const isWholesaler = entryType === 'wholesaler';

  return (
    <div className="max-w-xl mx-auto bg-white p-6 sm:p-8 rounded-xl shadow-sm border border-slate-200">
      <div className="flex items-center justify-between gap-3 mb-6 pb-4 border-b border-slate-100">
        <div className="flex items-center space-x-3">
          <div
            className={`p-2.5 rounded-lg ${
              isWholesaler ? 'bg-indigo-50 text-indigo-600' : 'bg-blue-50 text-blue-600'
            }`}
          >
            {isWholesaler ? <Package className="w-6 h-6" /> : <Store className="w-6 h-6" />}
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              {isWholesaler ? 'Add New Wholesaler' : 'Add New Shop'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              {isWholesaler
                ? 'Saved separately in the Wholesalers page'
                : 'Enter shop name, mobile number, and location'}
            </p>
          </div>
        </div>

        {isWholesaler && (
          <Link
            to="/wholesalers"
            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700 bg-indigo-50 px-2.5 py-1.5 rounded-lg border border-indigo-200 whitespace-nowrap"
          >
            <span>Wholesalers</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        )}
      </div>

      {/* Contact Type Selector: Shop (Default) vs Wholesalers (Optional) */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Select Category
          </span>
          <span className="text-[11px] text-slate-400">Wholesaler is optional (Default: Shop)</span>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setEntryType('shop')}
            className={`relative flex items-center gap-3 p-3.5 rounded-xl border-2 text-left transition-all cursor-pointer ${
              !isWholesaler
                ? 'border-blue-600 bg-blue-50/60 text-blue-900 shadow-xs'
                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
            }`}
          >
            <div
              className={`p-2 rounded-lg ${
                !isWholesaler ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'
              }`}
            >
              <Store className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold leading-tight">Shop</div>
              <div className="text-[11px] text-slate-500">Default</div>
            </div>
            {!isWholesaler && (
              <CheckCircle2 className="w-4 h-4 text-blue-600 absolute top-2.5 right-2.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setEntryType('wholesaler')}
            className={`relative flex items-center gap-3 p-3.5 rounded-xl border-2 text-left transition-all cursor-pointer ${
              isWholesaler
                ? 'border-indigo-600 bg-indigo-50/70 text-indigo-950 shadow-xs'
                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
            }`}
          >
            <div
              className={`p-2 rounded-lg ${
                isWholesaler ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'
              }`}
            >
              <Package className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold leading-tight">Wholesalers</div>
              <div className="text-[11px] text-slate-500">Optional • Separate</div>
            </div>
            {isWholesaler && (
              <CheckCircle2 className="w-4 h-4 text-indigo-600 absolute top-2.5 right-2.5" />
            )}
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5 flex items-center">
            {isWholesaler ? (
              <Package className="w-4 h-4 mr-1.5 text-indigo-500" />
            ) : (
              <Store className="w-4 h-4 mr-1.5 text-slate-400" />
            )}
            {isWholesaler ? 'Wholesaler Name *' : 'Shop Name *'}
          </label>
          <input
            type="text"
            name="shop_name"
            required
            value={formData.shop_name}
            onChange={handleChange}
            className="block w-full rounded-lg border-slate-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm p-3 border"
            placeholder={
              isWholesaler
                ? 'Enter wholesaler name (e.g. Sri Sai Wholesale Traders)'
                : 'Enter shop name (e.g. Sri Lakshmi Stores)'
            }
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5 flex items-center">
            <Phone className="w-4 h-4 mr-1.5 text-slate-400" />
            Mobile Number *
          </label>
          <div className="flex rounded-lg shadow-sm">
            <span className="inline-flex items-center rounded-l-lg border border-r-0 border-slate-300 bg-slate-50 px-3.5 text-slate-500 font-medium sm:text-sm">
              +91
            </span>
            <input
              type="tel"
              name="mobile_number"
              required
              maxLength={10}
              value={formData.mobile_number}
              onChange={handleChange}
              className="block w-full min-w-0 flex-1 rounded-none rounded-r-lg border-slate-300 focus:border-blue-500 focus:ring-blue-500 sm:text-sm p-3 border"
              placeholder="10-digit number"
            />
          </div>
        </div>

        {/* Location field: Dropdown for Shop, Plain Text input for Wholesaler */}
        {isWholesaler ? (
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5 flex items-center">
              <MapPin className="w-4 h-4 mr-1.5 text-indigo-500" />
              Location *
            </label>
            <input
              type="text"
              name="location_text"
              required
              value={formData.location_text}
              onChange={handleChange}
              className="block w-full rounded-lg border-slate-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-3 border"
              placeholder="Write wholesaler location (e.g. APMC Yard, Hubli)"
            />
            <p className="mt-1.5 text-xs text-slate-500">
              Enter the location manually as text for this wholesaler.
            </p>
          </div>
        ) : (
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5 flex items-center">
              <MapPin className="w-4 h-4 mr-1.5 text-slate-400" />
              Location *
            </label>
            <select
              name="location_id"
              required
              value={formData.location_id}
              onChange={handleChange}
              className="block w-full rounded-lg border-slate-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm p-3 border bg-white"
            >
              <option value="">Select a location...</option>
              {locations.map(loc => (
                <option key={loc.id} value={loc.id}>
                  {loc.location_name}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-xs text-slate-500">
              Don't see the location? Add it in Settings.
            </p>
          </div>
        )}

        <div className="flex gap-4 pt-4 border-t border-slate-200">
          <button
            type="submit"
            disabled={loading}
            className={`flex-1 text-white px-5 py-3 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2 transition-colors font-medium flex justify-center items-center disabled:opacity-50 text-sm cursor-pointer ${
              isWholesaler
                ? 'bg-indigo-600 hover:bg-indigo-700 focus:ring-indigo-500'
                : 'bg-blue-600 hover:bg-blue-700 focus:ring-blue-500'
            }`}
          >
            {loading ? 'Saving...' : isWholesaler ? 'Save Wholesaler' : 'Save Shop'}
          </button>
          <button
            type="button"
            onClick={handleClear}
            className="flex-1 bg-white text-slate-700 px-5 py-3 rounded-lg shadow-sm border border-slate-300 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 transition-colors font-medium text-sm cursor-pointer"
          >
            Clear Form
          </button>
        </div>
      </form>
    </div>
  );
};
