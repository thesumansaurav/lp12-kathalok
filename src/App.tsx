import { useState, useEffect, useRef } from 'react';
import { ShieldCheck, Star, Clock, Loader2, CheckCircle } from 'lucide-react';

const API_URL = 'https://api.kathalok.in';
const STATUS_API = 'https://api.kathalok.in/api/v1/subscriptions/order-status';
const POLL_INTERVAL_MS = 3000;
const POLL_TIMEOUT_MS = 60000;

type UpiApp = 'GPAY' | 'PHONEPE' | 'PAYTM' | 'BHIM' | 'AMAZONPAY' | 'DEFAULT';
type Phase = 'idle' | 'redirecting' | 'polling' | 'success' | 'timeout' | 'error';

const UPI_APPS: { id: UpiApp; label: string; icon: string }[] = [
  {
    id: 'GPAY',
    label: 'GPay',
    icon: `<img src="/icons/gpay.svg" alt="GPay" style="width:100%;height:100%;object-fit:contain;background:#fff;padding:4px;border-radius:inherit;" />`,
  },
  {
    id: 'PHONEPE',
    label: 'PhonePe',
    icon: `<img src="/icons/phonepe.svg" alt="PhonePe" style="width:100%;height:100%;object-fit:contain;background:#fff;padding:4px;border-radius:inherit;" />`,
  },
  {
    id: 'PAYTM',
    label: 'Paytm',
    icon: `<img src="/icons/paytm.svg" alt="Paytm" style="width:100%;height:100%;object-fit:contain;background:#fff;padding:2px;border-radius:inherit;" />`,
  },
  {
    id: 'BHIM',
    label: 'BHIM',
    icon: `<img src="/icons/bhim.svg" alt="BHIM" style="width:100%;height:100%;object-fit:contain;background:#fff;padding:2px;border-radius:inherit;" />`,
  },
  {
    id: 'AMAZONPAY',
    label: 'Amazon Pay',
    icon: `<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:100%;background:#232f3e;border-radius:inherit;"><text x="50%" y="43%" dominant-baseline="middle" text-anchor="middle" fill="#fff" font-size="8" font-weight="700" font-family="Arial">amazon</text><text x="50%" y="67%" dominant-baseline="middle" text-anchor="middle" fill="#ff9900" font-size="8" font-weight="700" font-family="Arial">pay</text></svg>`,
  },
  {
    id: 'DEFAULT',
    label: 'Other UPI',
    icon: `<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:100%;background:#1a1a2e;border-radius:inherit;"><text x="50%" y="42%" dominant-baseline="middle" text-anchor="middle" fill="#ff8c00" font-size="9" font-weight="800" font-family="Arial">UPI</text><path d="M16 31h16M24 27l4-4-4-4" stroke="#ff8c00" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  },
];

function App() {
  const [mobile, setMobile] = useState('');
  const [lpId, setLpId] = useState<string | null>(null);
  const [clickId, setClickId] = useState<string | null>(null);
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  const [selectedApp, setSelectedApp] = useState<UpiApp>('GPAY');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const [countdown, setCountdown] = useState(60);

  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const deadlineRef = useRef<number>(0);
  const orderIdRef = useRef<string>('');
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const m = params.get('mobile');
    const l = params.get('lp_id') || '12';
    const c = params.get('click_id') || params.get('clickid') || params.get('subid') || params.get('sub_id') || '';
    
    if (m) setMobile(m);
    setLpId(l);
    setClickId(c);
  }, []);

  // Click-outside closes dropdown
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
      if (countdownRef.current) clearInterval(countdownRef.current);
    };
  }, []);

  const planName = 'Monthly Premium';
  const planPrice = '249';
  const planPeriod = '/month';
  const planId = 'monthly_plan';

  const startCountdown = () => {
    setCountdown(60);
    countdownRef.current = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          if (countdownRef.current) clearInterval(countdownRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const stopCountdown = () => {
    if (countdownRef.current) {
      clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
  };

  const setSubscriberCookie = (mobileNum: string) => {
    const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toUTCString();
    document.cookie = `subscriber_mobile=${encodeURIComponent(mobileNum)}; expires=${expires}; path=/; domain=.kathalok.in; SameSite=Lax`;
  };

  const pollOrderStatus = (orderId: string) => {
    if (Date.now() >= deadlineRef.current) {
      stopCountdown();
      setPhase('timeout');
      return;
    }

    fetch(`${STATUS_API}/${orderId}/`)
      .then((res) => res.json())
      .then((data) => {
        const status = (
          data.status || data.order_status || data.cf_status || ''
        ).toString().toUpperCase();

        if (['ACTIVE', 'SUCCESS', 'PAID'].includes(status)) {
          stopCountdown();
          setPhase('success');
          const mobileNum = data.mobile_number || mobile;
          if (mobileNum) setSubscriberCookie(mobileNum);
          setTimeout(() => {
            window.location.href = 'https://kathalok.in/?login_success=1';
          }, 1500);
        } else {
          pollTimerRef.current = setTimeout(() => pollOrderStatus(orderId), POLL_INTERVAL_MS);
        }
      })
      .catch(() => {
        pollTimerRef.current = setTimeout(() => pollOrderStatus(orderId), POLL_INTERVAL_MS);
      });
  };

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mobile || mobile.length < 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (!selectedApp) {
      setError('Please select a UPI app to continue.');
      return;
    }
    setLoading(true);
    setError('');
    
    try {
      // ── STEP 1: Create subscription
      const payload: Record<string, string> = {
        lp_id: lpId || '12',
        mobile_number: mobile,
        cashfree_plan_id: planId
      };
      if (clickId) payload.click_id = clickId;

      const res1 = await fetch(`${API_URL}/api/v1/subscriptions/lp-click-subscription/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload)
      });
      
      const type1 = res1.headers.get('content-type') || '';
      let data1: any = {};
      if (type1.includes('application/json')) {
        data1 = await res1.json();
      } else {
        const text = await res1.text();
        try { data1 = JSON.parse(text); } catch (_) { data1 = { raw: text }; }
      }

      if (data1.is_subscribed) {
        const mobileNum = data1.mobile_number;
        if (mobileNum) setSubscriberCookie(mobileNum);
        window.location.href = 'https://kathalok.in/';
        return;
      }

      if (!res1.ok) {
        throw new Error(data1.detail || data1.message || data1.error || data1.cashfree_plan_id?.[0] || 'Failed to create subscription.');
      }
      
      const orderId =
        data1.order_id ||
        data1.cf_subscription_id ||
        data1.subscription_id ||
        data1.data?.order_id ||
        data1.data?.cf_subscription_id ||
        data1.data?.subscription_id;

      if (!orderId) throw new Error('Could not get subscription ID. Please try again.');
      orderIdRef.current = orderId;

      // ── STEP 2: Get UPI intent deep-links
      const res2 = await fetch(
        `${API_URL}/api/v1/subscriptions/intent-subscription/${orderId}/`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        }
      );

      const type2 = res2.headers.get('content-type') || '';
      let data2: any = {};
      if (type2.includes('application/json')) {
        data2 = await res2.json();
      } else {
        const text = await res2.text();
        try { data2 = JSON.parse(text); } catch (_) { data2 = { raw: text }; }
      }

      if (!res2.ok) {
        throw new Error(data2.detail || data2.message || data2.error || 'Failed to get payment link.');
      }

      const upiIntentData =
        data2.cashfree?.data?.payload?.upiIntentData ||
        data2.data?.cashfree?.data?.payload?.upiIntentData ||
        data2.upiIntentData;

      if (!upiIntentData) throw new Error('Payment links not available. Please try again.');

      // ── STEP 3: Detect OS and fire deep-link
      const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream;
      const linkMap: Record<string, string> = isIos
        ? upiIntentData.iosAuthAppLinks || {}
        : upiIntentData.androidAuthAppLinks || {};

      const deepLink = linkMap[selectedApp] || linkMap['DEFAULT'];
      if (!deepLink) throw new Error('No UPI link found for the selected app. Please try another.');

      // ── STEP 4: Redirect to UPI app + start polling
      setPhase('redirecting');
      window.location.href = deepLink;

      setTimeout(() => {
        setPhase('polling');
        setLoading(false);
        deadlineRef.current = Date.now() + POLL_TIMEOUT_MS;
        startCountdown();
        pollOrderStatus(orderId);
      }, 2000);

    } catch (err: any) {
      setError(err.message || 'A network error occurred. Please try again.');
      setLoading(false);
    }
  };

  const renderPhaseContent = () => {
    if (phase === 'success') {
      return (
        <div className="phase-box success-box">
          <CheckCircle size={48} color="#4ade80" strokeWidth={1.5} />
          <p className="phase-title">Payment Successful!</p>
          <p className="phase-sub">Logging you in to Kathalok…</p>
        </div>
      );
    }
    
    if (phase === 'timeout') {
      return (
        <div className="phase-box timeout-box">
          <Clock size={48} color="#fb923c" strokeWidth={1.5} />
          <p className="phase-title">Verification Timed Out</p>
          <p className="phase-sub">
            If you completed the payment, your access will be activated shortly.
            <br /><br />
            <a href="https://kathalok.in/" className="try-link">Try signing in →</a>
          </p>
        </div>
      );
    }

    if (phase === 'polling' || phase === 'redirecting') {
      return (
        <div className="phase-box polling-box">
          <Loader2 size={48} color="#fa8112" strokeWidth={1.5} className="spin" />
          <p className="phase-title">
            {phase === 'redirecting' ? 'Opening UPI App…' : 'Verifying Payment…'}
          </p>
          <p className="phase-sub">
            {phase === 'redirecting'
              ? 'Complete the UPI mandate in the app, then come back here.'
              : `Checking payment status — please wait up to ${countdown}s`}
          </p>
          {phase === 'polling' && (
            <div className="countdown-bar">
              <div
                className="countdown-fill"
                style={{ width: `${(countdown / 60) * 100}%` }}
              />
            </div>
          )}
        </div>
      );
    }

    return null;
  };

  return (
    <div className="page-wrapper" style={{ position: 'relative', minHeight: '100vh', width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#0f0f11', overflowX: 'hidden', fontFamily: 'inherit' }}>

      {/* Mobile-specific styles */}
      <style>{`
        @media (max-width: 1023px) {
          .page-wrapper { align-items: flex-end !important; padding-top: 0px !important; }
          .main-logo { width: 140px !important; position: absolute !important; top: 16px !important; left: 16px !important; z-index: 30 !important; }
          .main-container { padding: 0px 16px 24px !important; min-height: 100vh !important; display: flex !important; flex-direction: column !important; justify-content: flex-end !important; }
          .subscription-card { padding: 24px !important; border-radius: 20px !important; margin-top: auto; }
          .subscription-form { gap: 16px !important; }
          .plan-card { padding: 12px 16px !important; }
          .plan-name { font-size: 0.95rem !important; }
          .plan-price { font-size: 1.4rem !important; }
          .mobile-input { padding: 10px 12px !important; font-size: 0.9rem !important; }
          .pay-row { height: 50px !important; }
          
          .mobile-subtitle { font-size: 0.45rem !important; margin-bottom: 2px !important; }
          .mobile-title { font-size: 1.35rem !important; line-height: 1.1 !important; margin-bottom: 6px !important; }
          .mobile-desc { font-size: 0.7rem !important; margin-bottom: 12px !important; }
        }
      `}</style>

      {/* Background Image */}
      <div style={{ position: 'absolute', inset: 0, zIndex: 0 }}>
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to right, rgba(0,0,0,0) 0%, rgba(0,0,0,0.8) 100%)', zIndex: 1 }} className="hidden md:block"></div>
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to bottom, rgba(0,0,0,0) 0%, rgba(0,0,0,0.9) 100%)', zIndex: 1 }} className="md:hidden"></div>
        <img src="/bg-lp11.jpg" className="w-full h-full object-cover" alt="bg" />
      </div>

      {/* Logo */}
      <img src="/logo.png" alt="Kathalok" className="main-logo hidden md:block" style={{ position: 'absolute', top: '3rem', left: '3rem', width: '160px', zIndex: 30 }} />
      <img src="/logo.png" alt="Kathalok" className="main-logo md:hidden" style={{ position: 'absolute', top: '1.5rem', left: '1.5rem', width: '120px', zIndex: 30 }} />

      {/* Main container */}
      <div
        className="relative z-20 w-full main-container flex flex-col justify-end lg:justify-center lg:items-end"
        style={{ maxWidth: '1200px', margin: '0 auto', padding: '3rem 3rem', minHeight: '100vh' }}
      >
        <div style={{ width: '100%', maxWidth: '440px' }}>
          <div className="subscription-card" style={{
            background: 'rgba(15, 15, 17, 0.6)',
            backdropFilter: 'blur(8px)',
            border: '1px solid rgba(250, 129, 18, 0.4)',
            borderRadius: '16px',
            padding: '24px',
            boxShadow: '0 10px 30px rgba(0,0,0,0.7)'
          }}>
            
            {phase === 'idle' ? (
              <>
                <h3 className="mobile-subtitle" style={{ color: '#d4a373', fontSize: '0.6rem', fontWeight: 600, letterSpacing: '0.15em', textTransform: 'uppercase', marginBottom: '4px' }}>
                  Premium Audio Stories
                </h3>
                <h2 className="mobile-title" style={{ fontFamily: 'Georgia, serif', fontSize: '2rem', fontWeight: 700, color: '#f8f8f2', lineHeight: 1.1, marginBottom: '8px', letterSpacing: '-0.02em' }}>
                  Listen.<br/>Imagine. Feel.
                </h2>
                <p className="mobile-desc" style={{ fontSize: '0.8rem', color: '#c4c4c4', marginBottom: '16px' }}>
                  Enter your mobile number to start listening.
                </p>

                  <form className="subscription-form" onSubmit={handleSubscribe} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>



                    {/* Mobile Input */}
                    <div style={{
                      background: '#fff',
                      borderRadius: '8px',
                      overflow: 'hidden'
                    }}>
                      <input
                        className="mobile-input"
                        type="tel"
                        value={mobile}
                        onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))}
                        placeholder="Enter Mobile Number"
                        maxLength={10}
                        style={{
                          width: '100%', display: 'block', background: 'transparent',
                          padding: '10px 12px',
                          fontSize: '0.9rem', color: '#000',
                          outline: 'none', border: 'none',
                        }}
                        required
                      />
                    </div>

                    {error && (
                      <div style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.2)', color: '#f87171', fontSize: '0.875rem', padding: '12px 14px', borderRadius: '10px', display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                        <ShieldCheck size={16} style={{ marginTop: '2px', flexShrink: 0 }} />
                        <p>{error}</p>
                      </div>
                    )}

                    {/* UPI selector + Continue button row */}
                    <div className="pay-row" style={{ height: '46px' }}>
                      <div className="pay-via-wrap" ref={dropdownRef}>
                        <button
                          type="button"
                          className="pay-via-btn"
                          style={{
                            background: '#1a1b23',
                            border: '1px solid rgba(250,129,18,0.3)',
                            borderRadius: '8px'
                          }}
                          onClick={() => setDropdownOpen((o) => !o)}
                        >
                          <span
                            className="pay-via-icon"
                            dangerouslySetInnerHTML={{ __html: UPI_APPS.find((a) => a.id === selectedApp)?.icon || '' }}
                          />
                          <span className="pay-via-chevron">▾</span>
                        </button>

                        {dropdownOpen && (
                          <div className="upi-dropdown-list" style={{
                            background: '#1a1b23',
                            border: '1px solid rgba(250,129,18,0.3)',
                            boxShadow: '0 -8px 32px rgba(0, 0, 0, 0.6)'
                          }}>
                            {UPI_APPS.map((app) => (
                              <button
                                key={app.id}
                                type="button"
                                className={`upi-drop-item${selectedApp === app.id ? ' active' : ''}`}
                                style={{
                                  borderBottom: '1px solid rgba(250,129,18,0.1)',
                                  color: '#fff'
                                }}
                                onClick={() => { setSelectedApp(app.id); setDropdownOpen(false); }}
                              >
                                <span
                                  className="upi-drop-icon"
                                  dangerouslySetInnerHTML={{ __html: app.icon }}
                                />
                                <span className="upi-drop-label" style={{ color: selectedApp === app.id ? 'var(--color-accent)' : '#eee' }}>{app.label}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <button
                        className="continue-btn"
                        type="submit"
                        disabled={loading}
                        style={{
                          flex: 1, height: '100%',
                          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                          background: '#fbbd30', color: '#000',
                          fontWeight: 800, fontSize: '0.9rem', letterSpacing: '0.05em',
                          borderRadius: '8px',
                          border: 'none', cursor: 'pointer',
                          transition: 'background 0.2s, transform 0.2s',
                          opacity: loading ? 0.5 : 1
                        }}
                        onMouseEnter={e => (e.currentTarget.style.background = '#e6ab2c')}
                        onMouseLeave={e => (e.currentTarget.style.background = '#fbbd30')}
                      >
                        {loading ? (
                          <Loader2 className="spin" size={24} />
                        ) : (
                          <>CONTINUE TO LISTEN</>
                        )}
                      </button>
                    </div>
                  </form>
                </>
              ) : (
                renderPhaseContent()
              )}

            </div>
          </div>
      </div>
    </div>
  );
}

export default App;
