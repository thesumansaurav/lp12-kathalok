import { useState, useEffect } from 'react';
// @ts-ignore
import { load } from '@cashfreepayments/cashfree-js';
import { ShieldCheck } from 'lucide-react';

const API_URL = ''; // Routed via Vite proxy locally and Netlify _redirects in production

function App() {
  const [mobile, setMobile] = useState('');
  const [clickId, setClickId] = useState<string | null>(null);
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  const [cashfree, setCashfree] = useState<any>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const m = params.get('mobile');
    const c = params.get('click_id') || params.get('clickid') || params.get('subid') || params.get('sub_id') || '';
    
    if (m) setMobile(m);
    setClickId(c);

    load({ mode: 'production' }).then((cf: any) => {
      setCashfree(cf);
    });
  }, []);

  const planId = 'monthly_plan';

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mobile || mobile.length < 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }
    setLoading(true);
    setError('');
    
    try {
      const payload: Record<string, string> = {
        lp_id: '12', 
        mobile_number: mobile,
        cashfree_plan_id: planId
      };
      
      if (clickId) {
        payload.click_id = clickId;
      }

      const orderRes = await fetch(`${API_URL}/api/v1/subscriptions/lp-click-subscription/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(payload)
      });
      
      const type = orderRes.headers.get("content-type") || "";
      let orderData: any = {};
      if (type.includes("application/json")) {
        orderData = await orderRes.json();
      } else {
        const text = await orderRes.text();
        try { orderData = JSON.parse(text); } catch (_) { orderData = { raw: text }; }
      }

      // Already subscribed
      if (orderData.is_subscribed) {
        const mobileNum = orderData.mobile_number;
        if (mobileNum) {
          const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toUTCString();
          document.cookie = `subscriber_mobile=${encodeURIComponent(mobileNum)}; expires=${expires}; path=/; domain=.kathalok.in; SameSite=Lax`;
        }
        window.location.href = 'https://kathalok.in/';
        return;
      }

      if (!orderRes.ok) {
        const errorMsg = orderData.detail || orderData.message || orderData.error || orderData.cashfree_plan_id?.[0] || 'Failed to create subscription order.';
        throw new Error(errorMsg);
      }
      
      // New subscription checkout URL
      const paymentUrl =
        orderData.payment_url || orderData.paymentUrl ||
        orderData.checkout_url || orderData.checkoutUrl ||
        orderData.redirect_url || orderData.redirectUrl ||
        orderData.data?.payment_url || orderData.data?.paymentUrl ||
        orderData.data?.checkout_url || orderData.data?.checkoutUrl ||
        orderData.data?.redirect_url || orderData.data?.redirectUrl;

      if (paymentUrl) {
        window.location.assign(paymentUrl);
        return;
      }

      // Fallback if cashfree session is returned instead
      if (orderData.data?.subscription_session_id && cashfree) {
        await cashfree.subscriptionsCheckout({
          subsSessionId: orderData.data.subscription_session_id,
          redirectTarget: '_self'
        });
      } else {
        throw new Error('Order ID or Payment URL missing. Please try again.');
      }
    } catch (err: any) {
      setError(err.message || 'A network error occurred. Please try again.');
      setLoading(false);
    }
  };

  return (
    <div className="page">
      <header className="site-header" style={{ position: 'absolute', top: 0, left: 0, width: '100%', padding: '24px 6vw', zIndex: 10 }}>
        <div className="brand" style={{ display: 'flex', alignItems: 'center' }}>
          <img src="/logo.png" alt="Kathalok" style={{ width: '150px', height: 'auto', maxHeight: '48px', objectFit: 'contain', objectPosition: 'left center' }} />
        </div>
      </header>

      <main className="shell">
        <section className="left">
          <div className="mobile-brand">
            <div className="mobile-brand-mark">▶</div>
            <div className="mobile-brand-name">Katha<span>lok</span></div>
          </div>
          <img src="/logo.png" alt="Kathalok audio story visual" style={{ opacity: 0 }} /> {/* Spacer/Visual if needed, handled in CSS */}
          <div className="left-content">
            <div className="single-line">Stories that awaken your imagination.</div>
            <h2>Listen to thousands of premium audiobooks <em>without ads.</em></h2>
            <p>Immerse yourself in high-quality Hindi audio stories from the best narrators.</p>
          </div>
        </section>

        <section className="right">
          <div className="kicker">Premium Audio Stories</div>
          <h1>Listen. Imagine. <span className="accent">Feel.</span></h1>
          <p className="lead">Enter your mobile number to start listening.</p>

          <div className="box">
            <form id="subscriptionForm" onSubmit={handleSubscribe} noValidate>
              


              <div className="form-row">
                <input 
                  id="mobile" 
                  type="tel" 
                  inputMode="numeric" 
                  autoComplete="tel" 
                  maxLength={10} 
                  placeholder="Enter Mobile Number" 
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))}
                  required 
                />
              </div>
              
              {error && (
                <div className="status" style={{ color: '#f87171', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', marginTop: '10px' }}>
                  <ShieldCheck size={16} />
                  <span>{error}</span>
                </div>
              )}

              <button id="continueBtn" type="submit" disabled={loading}>
                {loading ? 'PLEASE WAIT...' : 'CONTINUE TO LISTEN'}
              </button>
            </form>
          </div>
        </section>
      </main>
    </div>
  );
}

export default App;
