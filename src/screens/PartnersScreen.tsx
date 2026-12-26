import React, { useState, useEffect } from 'react';
import { Plus, Edit2, X, Loader2, MapPin, Phone, Mail, Check, ChevronDown, Trash2 } from 'lucide-react';
import { supabase, signUpWithoutSwitchingUser } from '../lib/supabase';

interface PartnersScreenProps {
  onNavigate: (route: string) => void;
}

interface Partner {
  id: string;
  email: string;
  name: string;
  phone: string;
  region: string;
  city: string;
  is_active: boolean;
  margin_share: number;
  coordinates: string;
  created_at: string;
}

const regions = ['city_wide', 'city_north', 'city_south', 'city_east', 'city_west'];

const defaultForm = { name: '', email: '', phone: '', region: 'city_wide', city: '', password: '', margin_share: 0, coordinates: '' };

export const PartnersScreen: React.FC<PartnersScreenProps> = () => {
  const [partners, setPartners] = useState<Partner[]>([]);
  const [todayOrders, setTodayOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState(defaultForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [regionDropdownOpen, setRegionDropdownOpen] = useState(false);

  useEffect(() => { loadPartners(); }, []);

  // Listen for global refresh
  useEffect(() => {
    const handler = () => loadPartners();
    window.addEventListener('admin-refresh', handler);
    return () => window.removeEventListener('admin-refresh', handler);
  }, []);

  const loadPartners = async () => {
    setLoading(true);
    const { data } = await supabase.from('partners').select('*').order('created_at', { ascending: false });

    // Fetch today's delivered orders
    const today = new Date();
    today.setHours(0,0,0,0);
    const { data: ordersData } = await supabase
      .from('orders')
      .select('id, created_at, total, status, user_id, assigned_partner_id')
      .eq('status', 'Delivered');

    const deliveredOrders = (ordersData || []).filter(o => {
        const d = new Date(o.created_at);
        return d >= today;
    });

    setTodayOrders(deliveredOrders);
    setPartners(data || []);
    setLoading(false);
  };

  const toggleActive = async (id: string, current: boolean) => {
    await supabase.from('partners').update({ is_active: !current }).eq('id', id);
    loadPartners();
  };

  const openCreate = () => {
    setEditId(null);
    setForm(defaultForm);
    setError(null);
    setRegionDropdownOpen(false);
    setModalOpen(true);
  };

  const openEdit = (p: Partner) => {
    setEditId(p.id);
    setForm({ name: p.name, email: p.email, phone: p.phone, region: p.region, city: p.city, password: '', margin_share: p.margin_share || 0, coordinates: p.coordinates || '' });
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);

    if (!form.name.trim() || !form.phone.trim() || !form.region || !form.city.trim() || form.margin_share === undefined || form.margin_share === null || Number.isNaN(form.margin_share) || (form.margin_share as any) === '' || (!editId && !form.password.trim())) {
      setError('Please fill out all mandatory fields: Partner Name, Phone, Password, Region, City, and Margin Share.');
      setSaving(false);
      return;
    }

    if (editId) {
      // Update partner info
      const update: any = { name: form.name, phone: form.phone, region: form.region, city: form.city, margin_share: Number(form.margin_share), coordinates: form.coordinates };
      await supabase.from('partners').update(update).eq('id', editId);

      // If password provided, update via Auth admin API (will need a server function)
      if (form.password) {
        // Note: Password reset for partners would typically use a server-side function
        setError('Password changes require server-side admin API. Partner can use forgot-password flow.');
      }
    } else {
      let registeredEmail = form.email.trim();
      if (!registeredEmail && form.phone) {
        const phoneClean = form.phone.replace(/\D/g, '').slice(-10);
        registeredEmail = `phone_${phoneClean}@medfield.phone`;
      }

      // Create new partner: first sign up in auth, then insert partner row
      const { data: authData, error: authError } = await signUpWithoutSwitchingUser(registeredEmail, form.password);

      // Supabase reports an email that is already in use as a user with no identities
      if (authError || !authData.user || authData.user.identities?.length === 0) {
        setError(authError?.message || 'An account with this email or phone already exists.');
        setSaving(false);
        return;
      }

      // Insert partner row
      const { error: insertError } = await supabase.from('partners').insert({
        user_id: authData.user.id,
        email: registeredEmail,
        name: form.name,
        phone: form.phone,
        region: form.region,
        city: form.city,
        margin_share: Number(form.margin_share),
        coordinates: form.coordinates,
        is_active: true,
      });

      if (insertError) {
        setError(insertError.message);
        setSaving(false);
        return;
      }
    }

    setSaving(false);
    setModalOpen(false);
    loadPartners();
  };

  const handleDelete = async (partnerId: string, partnerName: string) => {
    if (!window.confirm(`Are you sure you want to delete ${partnerName}? This action cannot be undone.`)) {
      return;
    }
    
    try {
      const { error: deleteError } = await supabase.from('partners').delete().eq('id', partnerId);
      if (deleteError) {
        alert(`Failed to delete partner: ${deleteError.message}`);
      } else {
        loadPartners();
      }
    } catch (err: any) {
      alert(`Error deleting partner: ${err.message}`);
    }
  };

  const formatRegion = (r: string) => r.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase());

  return (
    <div className="flex-1 p-6 flex flex-col gap-6 w-full max-w-[1440px] mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-[32px] leading-[40px] font-semibold text-on-surface">Partners</h2>
          <p className="text-sm text-on-surface-variant mt-1">Manage regional delivery partners across the city.</p>
        </div>
        <button onClick={openCreate} className="px-4 py-2.5 bg-primary text-on-primary rounded-lg text-xs font-semibold flex items-center gap-2 hover:bg-primary-container transition-colors">
          <Plus className="w-3.5 h-3.5" /> Add Partner
        </button>
      </div>

      {/* Partners Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {loading ? (
          <div className="col-span-2 py-12 text-center text-on-surface-variant">Loading partners...</div>
        ) : partners.length === 0 ? (
          <div className="col-span-2 bg-surface-container-lowest rounded-xl shadow-sm border border-outline-variant/30 p-12 text-center">
            <p className="text-on-surface-variant mb-4">No partners yet. Add your first delivery partner.</p>
          </div>
        ) : (
          partners.map((partner) => (
            <div
              key={partner.id}
              className={`bg-surface-container-lowest rounded-xl shadow-sm border p-6 flex flex-col gap-4 transition-all ${
                partner.is_active ? 'border-outline-variant/30 hover:shadow-md' : 'border-outline-variant/20 opacity-60'
              }`}
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-primary-container text-on-primary-container font-bold text-lg flex items-center justify-center flex-shrink-0">
                    {partner.name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-on-surface">{partner.name}</h3>
                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                      partner.is_active ? 'bg-secondary-container/30 text-on-secondary-container' : 'bg-error-container/30 text-on-error-container'
                    }`}>
                      {partner.is_active ? 'Active' : 'Disabled'}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button onClick={() => openEdit(partner)} className="p-2 rounded-lg hover:bg-surface-container text-on-surface-variant transition-colors" title="Edit Partner">
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button onClick={() => handleDelete(partner.id, partner.name)} className="p-2 rounded-lg hover:bg-error-container/50 text-error transition-colors" title="Delete Partner">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-2 text-sm text-on-surface-variant">
                <span className="flex items-center gap-2"><MapPin className="w-3.5 h-3.5 text-primary" /> {formatRegion(partner.region)} — {partner.city}</span>
                <span className="flex items-center gap-2"><Mail className="w-3.5 h-3.5" /> {partner.email}</span>
                {partner.phone && <span className="flex items-center gap-2"><Phone className="w-3.5 h-3.5" /> {partner.phone}</span>}
                <div className="mt-1 flex items-center gap-2">
                  <span className="text-xs font-semibold px-2 py-1 rounded bg-surface-container-high text-on-surface">Margin Share: {partner.margin_share || 0}%</span>
                </div>
              </div>

              {(() => {
                const pOrders = todayOrders.filter(o => o.assigned_partner_id === partner.id);
                const tSale = pOrders.reduce((sum, o) => sum + (o.total || 0), 0);
                const tRevenue = tSale * ((partner.margin_share || 0) / 100);
                
                return (
                  <>
                    <div className="grid grid-cols-3 gap-2 pt-3 border-t border-outline-variant/20 mt-1">
                      <div className="flex flex-col">
                        <span className="text-[10px] text-on-surface-variant uppercase tracking-wider">Sale (Today)</span>
                        <span className="font-semibold text-sm">₹{tSale}</span>
                      </div>
                      <div className="flex flex-col">
                        <span className="text-[10px] text-on-surface-variant uppercase tracking-wider">Revenue</span>
                        <span className="font-semibold text-sm text-secondary">₹{tRevenue.toFixed(2)}</span>
                      </div>
                      <div className="flex flex-col">
                        <span className="text-[10px] text-on-surface-variant uppercase tracking-wider">Orders</span>
                        <span className="font-semibold text-sm">{pOrders.length}</span>
                      </div>
                    </div>

                    {pOrders.length > 0 && (
                      <div className="mt-1 max-h-32 overflow-y-auto rounded bg-surface-container border border-outline-variant/30 scrollbar-hide">
                        <table className="w-full text-left text-[10px]">
                          <thead className="bg-surface-container-high sticky top-0 z-10">
                            <tr>
                              <th className="px-2 py-1.5 font-semibold text-on-surface-variant">Order ID</th>
                              <th className="px-2 py-1.5 font-semibold text-on-surface-variant">Customer</th>
                              <th className="px-2 py-1.5 font-semibold text-on-surface-variant text-right">Amount</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-outline-variant/20">
                            {pOrders.map(o => (
                              <tr key={o.id} className="hover:bg-surface-container-high transition-colors">
                                <td className="px-2 py-1.5 text-primary font-mono">{o.id.split('-')[0]}</td>
                                <td className="px-2 py-1.5 text-on-surface-variant truncate max-w-[80px]">{o.user_id.split('-')[0]}</td>
                                <td className="px-2 py-1.5 font-semibold text-right">₹{o.total}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </>
                );
              })()}

              <div className="flex items-center justify-between pt-3 border-t border-outline-variant/20 mt-auto">
                <span className="text-xs text-on-surface-variant">
                  Joined {new Date(partner.created_at).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}
                </span>
                <button
                  onClick={() => toggleActive(partner.id, partner.is_active)}
                  className={`relative w-10 h-5 rounded-full transition-colors ${partner.is_active ? 'bg-primary' : 'bg-outline-variant'}`}
                >
                  <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${partner.is_active ? 'left-5.5' : 'left-0.5'}`} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Create/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="bg-surface-container-lowest rounded-xl shadow-xl w-full max-w-[500px] sm:w-[500px] p-6 shrink-0 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-lg font-semibold text-on-surface">{editId ? 'Edit Partner' : 'Add Partner'}</h3>
              <button onClick={() => setModalOpen(false)} className="p-1 hover:bg-surface-container rounded-full"><X className="w-5 h-5" /></button>
            </div>

            {error && (
              <div className="mb-4 p-3 bg-error-container/50 text-on-error-container rounded-lg text-xs">{error}</div>
            )}

            <div className="flex flex-col gap-4">
              <div>
                <label className="text-xs font-semibold text-on-surface-variant mb-1 block">Partner Name <span className="text-error">*</span></label>
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-4 py-2.5 bg-surface-container-low border border-outline-variant rounded-lg text-sm focus:outline-none focus:border-primary" />
              </div>
              <div>
                <label className="text-xs font-semibold text-on-surface-variant mb-1 block">Email (Optional)</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  disabled={!!editId}
                  className="w-full px-4 py-2.5 bg-surface-container-low border border-outline-variant rounded-lg text-sm focus:outline-none focus:border-primary disabled:opacity-50"
                />
              </div>
              {!editId && (
                <div>
                  <label className="text-xs font-semibold text-on-surface-variant mb-1 block">Password <span className="text-error">*</span></label>
                  <input
                    type="password"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="Min 6 characters"
                    className="w-full px-4 py-2.5 bg-surface-container-low border border-outline-variant rounded-lg text-sm focus:outline-none focus:border-primary"
                  />
                </div>
              )}
              <div className="grid grid-cols-2 gap-4">
                <div className="relative">
                  <label className="text-xs font-semibold text-on-surface-variant mb-1 block">Region <span className="text-error">*</span></label>
                  <button
                    type="button"
                    onClick={() => setRegionDropdownOpen(!regionDropdownOpen)}
                    className="w-full px-4 py-2.5 bg-surface-container-low border border-outline-variant rounded-lg text-sm font-medium text-on-surface flex items-center justify-between focus:outline-none focus:border-primary transition-colors text-left"
                  >
                    <span>{formatRegion(form.region)}</span>
                    <ChevronDown className={`w-4 h-4 text-on-surface-variant transition-transform duration-200 ${regionDropdownOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {regionDropdownOpen && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setRegionDropdownOpen(false)} />
                      <div className="absolute z-50 left-0 right-0 top-full mt-1 bg-surface-container-lowest border border-outline-variant rounded-xl shadow-xl py-1.5 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                        {regions.map(r => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => {
                              setForm({ ...form, region: r });
                              setRegionDropdownOpen(false);
                            }}
                            className={`w-full text-left px-3.5 py-2.5 text-sm flex items-center justify-between transition-colors ${
                              form.region === r
                                ? 'bg-primary/10 text-primary font-semibold'
                                : 'text-on-surface hover:bg-surface-container'
                            }`}
                          >
                            <span>{formatRegion(r)}</span>
                            {form.region === r && <Check className="w-4 h-4 text-primary shrink-0" />}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
                <div>
                  <label className="text-xs font-semibold text-on-surface-variant mb-1 block">City <span className="text-error">*</span></label>
                  <input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="e.g. Gorakhpur" className="w-full px-4 py-2.5 bg-surface-container-low border border-outline-variant rounded-lg text-sm focus:outline-none focus:border-primary" />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-on-surface-variant mb-1 block">Phone <span className="text-error">*</span></label>
                <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-4 py-2.5 bg-surface-container-low border border-outline-variant rounded-lg text-sm focus:outline-none focus:border-primary" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-on-surface-variant mb-1 block">Margin Share (%) <span className="text-error">*</span></label>
                  <input type="number" step="0.1" value={form.margin_share} onChange={(e) => setForm({ ...form, margin_share: Number(e.target.value) })} className="w-full px-4 py-2.5 bg-surface-container-low border border-outline-variant rounded-lg text-sm focus:outline-none focus:border-primary" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-on-surface-variant mb-1 block">Location (Co-ordinates)</label>
                  <input value={form.coordinates} onChange={(e) => setForm({ ...form, coordinates: e.target.value })} placeholder="e.g. 26.76, 83.37" className="w-full px-4 py-2.5 bg-surface-container-low border border-outline-variant rounded-lg text-sm focus:outline-none focus:border-primary" />
                </div>
              </div>
              <button
                onClick={handleSave}
                disabled={saving || !form.name.trim() || !form.phone.trim() || !form.region || !form.city.trim() || form.margin_share === undefined || form.margin_share === null || Number.isNaN(form.margin_share) || (form.margin_share as any) === '' || (!editId && !form.password.trim())}
                className="w-full mt-2 bg-primary text-on-primary font-semibold text-sm py-3 rounded-lg hover:bg-primary-container transition-colors disabled:opacity-50 flex items-center justify-center gap-2 shadow-sm"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : editId ? 'Save Changes' : 'Create Partner'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
