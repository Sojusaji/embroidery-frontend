import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useCreateOrder } from '../../hook/useOrders';
import { usePostalCode } from '../../hook/usePostalCodeLookup.js';
import { useRazorpay } from "../../hook/useRazorpay.js";
import toast from 'react-hot-toast';

const INITIAL_ADDRESS_STATE = Object.freeze({
  fullName: '',
  phone: '',
  addressLine: '',
  city: '',
  postalCode: '',
  state: '',
  country: 'India',
});

const INITIAL_PINCODE_STATUS = Object.freeze({
  shipping: { loading: false, error: '' },
  billing: { loading: false, error: '' },
});

const RAZORPAY_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';

function loadRazorpayScript(src) {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }

    const existingScript = document.querySelector(`script[src="${src}"]`);
    if (existingScript) {
      existingScript.addEventListener('load', () => resolve(true), { once: true });
      existingScript.addEventListener('error', () => resolve(false), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function isAddressComplete(addr) {
  return Boolean(
    addr.fullName?.trim() &&
    addr.phone?.trim() &&
    addr.addressLine?.trim() &&
    addr.city?.trim() &&
    addr.state?.trim() &&
    /^\d{6}$/.test(addr.postalCode || '')
  );
}

function normalizeAddressPayload(addr) {
  return {
    fullName: addr.fullName.trim(),
    phone: addr.phone.trim(),
    addressLine: addr.addressLine.trim(),
    city: addr.city.trim(),
    postalCode: addr.postalCode.trim(),
    state: addr.state.trim(),
    country: addr.country || 'India',
  };
}

export default function CheckoutModal({
  isOpen,
  onClose,
  cartItems = [],
  product = null,
  variant = null,
  quantity = 1,
}) {
  const { mutateAsync: createOrder } = useCreateOrder();
  const { mutateAsync: sendPincode } = usePostalCode();
  const { mutateAsync: verifyRazorpayPayment } = useRazorpay();

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState('');

  const [paymentMethod, setPaymentMethod] = useState('razorpay'); // 'razorpay' | 'cod'
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  const [pincodeStatus, setPincodeStatus] = useState(INITIAL_PINCODE_STATUS);
  const [shipping, setShipping] = useState(INITIAL_ADDRESS_STATE);
  const [billing, setBilling] = useState(INITIAL_ADDRESS_STATE);
  const [sameAsShipping, setSameAsShipping] = useState(true);

  const latestPincodeRef = useRef({ shipping: '', billing: '' });

  useEffect(() => {
    if (!isOpen) return;

    setIdempotencyKey(crypto.randomUUID());
    setStep(1);
    setLoading(false);
    setFeedback({ type: '', message: '' });
    setPincodeStatus(INITIAL_PINCODE_STATUS);
    latestPincodeRef.current = { shipping: '', billing: '' };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !loading) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, loading, onClose]);

  const lookupAndFillAddress = useCallback(
    async (cleanPin, target) => {
      const setter = target === 'shipping' ? setShipping : setBilling;
      latestPincodeRef.current[target] = cleanPin;

      setPincodeStatus((prev) => ({
        ...prev,
        [target]: { loading: true, error: '' },
      }));

      try {
        const res = await sendPincode({ pincode: cleanPin });
        if (latestPincodeRef.current[target] !== cleanPin) return;

        const payload = res?.status !== undefined ? res : res?.data;
        const locationData = payload?.data;

        if (payload?.status && locationData) {
          const { district, state } = locationData;
          setter((prev) => ({
            ...prev,
            city: district || prev.city,
            state: state || prev.state,
          }));
          setPincodeStatus((prev) => ({
            ...prev,
            [target]: { loading: false, error: '' },
          }));
        } else {
          setPincodeStatus((prev) => ({
            ...prev,
            [target]: {
              loading: false,
              error: payload?.message || 'PIN code not found',
            },
          }));
        }
      } catch {
        if (latestPincodeRef.current[target] !== cleanPin) return;
        setPincodeStatus((prev) => ({
          ...prev,
          [target]: { loading: false, error: 'Unable to verify PIN code' },
        }));
      }
    },
    [sendPincode]
  );

  const handleAddressChange = useCallback(
    (target) => (e) => {
      const { name, value } = e.target;
      const setter = target === 'shipping' ? setShipping : setBilling;

      if (feedback.message) {
        setFeedback({ type: '', message: '' });
      }

      if (name === 'postalCode') {
        const cleanPin = value.replace(/\D/g, '').slice(0, 6);
        setter((prev) => ({ ...prev, postalCode: cleanPin }));

        if (cleanPin.length === 6) {
          lookupAndFillAddress(cleanPin, target);
        } else {
          latestPincodeRef.current[target] = cleanPin;
          setPincodeStatus((prev) => ({
            ...prev,
            [target]: { loading: false, error: '' },
          }));
        }
        return;
      }

      setter((prev) => ({ ...prev, [name]: value }));
    },
    [feedback.message, lookupAndFillAddress]
  );

  const handleShippingChange = handleAddressChange('shipping');
  const handleBillingChange = handleAddressChange('billing');

  const cartList = useMemo(() => {
    if (cartItems.length > 0) {
      return cartItems.map((item) => ({
        productId: item.id || item._id,
        quantity: item.quantity,
        variantId: item.variantId?._id || item.variantId?.id || undefined,
      }));
    }

    return [
      {
        productId: product?.id || product?._id,
        quantity,
        variantId: variant?.id || variant?._id || undefined,
      },
    ];
  }, [cartItems, product, variant, quantity]);

  const basePrice = useMemo(() => {
    if (cartItems.length > 0) {
      return cartItems.reduce((acc, item) => acc + item.quantity * item.price, 0);
    }
    return (variant?.price || product?.price || 0) * quantity;
  }, [cartItems, product, variant, quantity]);

  const handleProceedToPayment = () => {
    if (!isAddressComplete(shipping) || (!sameAsShipping && !isAddressComplete(billing))) {
      setFeedback({
        type: 'error',
        message: 'Please complete all required address fields with a valid 6-digit PIN code.',
      });
      return;
    }

    setFeedback({ type: '', message: '' });
    setStep(2);
  };


  const handleCheckoutSubmit = async () => {
    if (loading) return;

    try {
      setLoading(true);
      setFeedback({ type: '', message: '' });

      const activeBilling = sameAsShipping ? shipping : billing;
      const orderPayload = {
        idempotencyKey,
        items: cartList,
        paymentMethod,
        shippingAddress: normalizeAddressPayload(shipping),
        billingAddress: normalizeAddressPayload(activeBilling),
      };

      if (paymentMethod === 'cod') {
        await createOrder(orderPayload);
        toast.success('Order placed successfully');
        setLoading(false);
        onClose();
        return;
      }

      const isScriptLoaded = await loadRazorpayScript(RAZORPAY_SCRIPT_URL);
      if (!isScriptLoaded) {
        setFeedback({
          type: 'error',
          message: 'Payment gateway failed to load. Please check your connection.',
        });
        setLoading(false);
        return;
      }

      const order = await createOrder(orderPayload);
      const orderData = order?.data ?? order;
      const { orderId, amount, currency, dbOrderId } = orderData;

      const options = {
        key: import.meta.env.VITE_RAZORPAY_KEY_ID,
        amount: String(amount),
        currency: currency || 'INR',
        name: 'Stitch&Art',
        description: 'Secure E-Commerce Purchase',
        order_id: orderId,
        handler: async function (response) {
          try {
            await verifyRazorpayPayment({
              dbOrderId,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            toast.success('Order placed successfully');
            setLoading(false);
            onClose();
          } catch (verifyErr) {
            setLoading(false);
            setFeedback({
              type: 'error',
              message:
                verifyErr?.response?.data?.message ||
                'Payment received, verification pending. Check your orders page shortly.',
            });
          }
        },
        modal: {
          ondismiss: function () {
            setLoading(false);
          },
        },
        theme: {
          color: '#F59E0B',
        },
      };

      const paymentObject = new window.Razorpay(options);
      paymentObject.on('payment.failed', function (response) {
        setLoading(false);
        setFeedback({
          type: 'error',
          message: response?.error?.description || 'Payment failed. Please try again.',
        });
      });
      paymentObject.open();
    } catch (err) {
      setLoading(false);
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || err?.message || 'Checkout failed. Please try again.',
      });
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
    >
      <div className="w-full max-w-lg bg-[var(--color-background-card)] border border-white/10 rounded-2xl p-6 shadow-2xl relative text-[var(--color-foreground)] max-h-[90vh] overflow-y-auto">
        <button
          type="button"
          aria-label="Close checkout modal"
          disabled={loading}
          onClick={onClose}
          className="absolute top-4 right-4 text-gray-400 hover:text-[var(--color-foreground)] transition-colors cursor-pointer disabled:opacity-40"
        >
          ✕
        </button>

        <h2 id="checkout-modal-title" className="text-xl font-bold mb-1 text-[var(--color-foreground)]">
          Complete Your Order
        </h2>
        <p className="text-xs text-gray-400 mb-4">
          {step === 1 ? 'Step 1 of 2: Shipping & Details' : 'Step 2 of 2: Payment & Review'}
        </p>

        {feedback.message && (
          <div
            role="alert"
            className={`mb-4 rounded-xl px-3.5 py-2.5 text-xs font-medium border ${feedback.type === 'error'
              ? 'bg-red-500/10 border-red-500/30 text-red-300'
              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              }`}
          >
            {feedback.message}
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <h3 className="text-lg font-semibold">Shipping Address</h3>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-gray-400 mb-1 block">Full Name</label>
                <input
                  type="text"
                  name="fullName"
                  required
                  value={shipping.fullName}
                  onChange={handleShippingChange}
                  placeholder="John Doe"
                  className="w-full bg-[var(--color-surface)] border border-white/10 rounded-xl p-3 text-sm text-[var(--color-foreground)] focus:border-[var(--color-primary)] outline-none"
                />
              </div>
              <div>
                <label className="text-xs text-gray-400 mb-1 block">Phone Number</label>
                <input
                  type="tel"
                  name="phone"
                  required
                  value={shipping.phone}
                  onChange={handleShippingChange}
                  placeholder="+91 98765 43210"
                  className="w-full bg-[var(--color-surface)] border border-white/10 rounded-xl p-3 text-sm text-[var(--color-foreground)] focus:border-[var(--color-primary)] outline-none"
                />
              </div>
            </div>

            <div>
              <label className="text-xs text-gray-400 mb-1 block">Street Address</label>
              <input
                type="text"
                name="addressLine"
                required
                value={shipping.addressLine}
                onChange={handleShippingChange}
                placeholder="House/Flat no., Street, Landmark"
                className="w-full bg-[var(--color-surface)] border border-white/10 rounded-xl p-3 text-sm text-[var(--color-foreground)] focus:border-[var(--color-primary)] outline-none"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-xs text-gray-400 mb-1 block">Postal Code</label>
                <input
                  type="text"
                  inputMode="numeric"
                  name="postalCode"
                  required
                  maxLength={6}
                  value={shipping.postalCode}
                  onChange={handleShippingChange}
                  placeholder="682001"
                  className="w-full bg-[var(--color-surface)] border border-white/10 rounded-xl p-3 text-sm text-[var(--color-foreground)] focus:border-[var(--color-primary)] outline-none"
                />
                {pincodeStatus.shipping.loading && (
                  <p className="text-[11px] text-amber-400 mt-1">Fetching location...</p>
                )}
                {pincodeStatus.shipping.error && (
                  <p className="text-[11px] text-red-400 mt-1">{pincodeStatus.shipping.error}</p>
                )}
              </div>

              <div>
                <label className="text-xs text-gray-400 mb-1 block">City / District</label>
                <input
                  type="text"
                  name="city"
                  required
                  value={shipping.city}
                  onChange={handleShippingChange}
                  placeholder="City"
                  className="w-full bg-[var(--color-surface)] border border-white/10 rounded-xl p-3 text-sm text-[var(--color-foreground)] focus:border-[var(--color-primary)] outline-none"
                />
              </div>

              <div>
                <label className="text-xs text-gray-400 mb-1 block">State</label>
                <input
                  type="text"
                  name="state"
                  required
                  value={shipping.state}
                  onChange={handleShippingChange}
                  placeholder="State"
                  className="w-full bg-[var(--color-surface)] border border-white/10 rounded-xl p-3 text-sm text-[var(--color-foreground)] focus:border-[var(--color-primary)] outline-none"
                />
              </div>
            </div>

            <div className="flex items-center space-x-2 py-2">
              <input
                type="checkbox"
                id="sameAsShipping"
                checked={sameAsShipping}
                onChange={(e) => setSameAsShipping(e.target.checked)}
                className="h-4 w-4 text-blue-600 rounded"
              />
              <label htmlFor="sameAsShipping" className="text-sm font-medium cursor-pointer">
                Billing address is the same as shipping address
              </label>
            </div>

            {!sameAsShipping && (
              <div className="space-y-4 border-t border-white/10 pt-4">
                <h3 className="text-lg font-semibold">Billing Address</h3>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-gray-400 mb-1 block">Full Name</label>
                    <input
                      type="text"
                      name="fullName"
                      required={!sameAsShipping}
                      value={billing.fullName}
                      onChange={handleBillingChange}
                      placeholder="John Doe"
                      className="w-full bg-[var(--color-surface)] border border-white/10 rounded-xl p-3 text-sm text-[var(--color-foreground)] focus:border-[var(--color-primary)] outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-gray-400 mb-1 block">Phone Number</label>
                    <input
                      type="tel"
                      name="phone"
                      required={!sameAsShipping}
                      value={billing.phone}
                      onChange={handleBillingChange}
                      placeholder="+91 98765 43210"
                      className="w-full bg-[var(--color-surface)] border border-white/10 rounded-xl p-3 text-sm text-[var(--color-foreground)] focus:border-[var(--color-primary)] outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs text-gray-400 mb-1 block">Street Address</label>
                  <input
                    type="text"
                    name="addressLine"
                    required={!sameAsShipping}
                    value={billing.addressLine}
                    onChange={handleBillingChange}
                    placeholder="House/Flat no., Street, Landmark"
                    className="w-full bg-[var(--color-surface)] border border-white/10 rounded-xl p-3 text-sm text-[var(--color-foreground)] focus:border-[var(--color-primary)] outline-none"
                  />
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs text-gray-400 mb-1 block">Postal Code</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      name="postalCode"
                      required={!sameAsShipping}
                      maxLength={6}
                      value={billing.postalCode}
                      onChange={handleBillingChange}
                      placeholder="682001"
                      className="w-full bg-[var(--color-surface)] border border-white/10 rounded-xl p-3 text-sm text-[var(--color-foreground)] focus:border-[var(--color-primary)] outline-none"
                    />
                    {pincodeStatus.billing.loading && (
                      <p className="text-[11px] text-amber-400 mt-1">Fetching location...</p>
                    )}
                    {pincodeStatus.billing.error && (
                      <p className="text-[11px] text-red-400 mt-1">{pincodeStatus.billing.error}</p>
                    )}
                  </div>

                  <div>
                    <label className="text-xs text-gray-400 mb-1 block">City / District</label>
                    <input
                      type="text"
                      name="city"
                      required={!sameAsShipping}
                      value={billing.city}
                      onChange={handleBillingChange}
                      placeholder="City"
                      className="w-full bg-[var(--color-surface)] border border-white/10 rounded-xl p-3 text-sm text-[var(--color-foreground)] focus:border-[var(--color-primary)] outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-gray-400 mb-1 block">State</label>
                    <input
                      type="text"
                      name="state"
                      required={!sameAsShipping}
                      value={billing.state}
                      onChange={handleBillingChange}
                      placeholder="State"
                      className="w-full bg-[var(--color-surface)] border border-white/10 rounded-xl p-3 text-sm text-[var(--color-foreground)] focus:border-[var(--color-primary)] outline-none"
                    />
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleProceedToPayment}
              className="w-full mt-4 py-3.5 bg-gradient-to-r from-[var(--color-primary)] to-[var(--color-primary-dark)] text-black font-bold rounded-xl transition-all shadow-lg shadow-amber-500/25 hover:opacity-90 cursor-pointer"
            >
              Proceed to Payment
            </button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="bg-[var(--color-surface)] p-4 rounded-xl border border-white/5 space-y-2">
              <div className="flex justify-between text-sm text-gray-300">
                <span>Items Overview:</span>
                <span className="font-semibold text-[var(--color-foreground)] text-right">
                  {cartItems.length > 0
                    ? `${cartItems.length} unique item(s) in cart`
                    : `${product?.name} ${variant?.name ? `- ${variant.name}` : ''} (x${quantity})`}
                </span>
              </div>
              <div className="flex justify-between text-xs text-gray-400">
                <span>Subtotal:</span>
                <span>₹{basePrice}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-[var(--color-primary)] pt-2 border-t border-white/5">
                <span>Total Payable:</span>
                <span>₹{basePrice}</span>
              </div>
            </div>

            <div>
              <label className="text-xs text-gray-400 mb-2 block">Select Payment Method</label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('razorpay')}
                  className={`p-3 rounded-xl border text-sm font-medium flex items-center justify-center gap-2 cursor-pointer transition-all ${paymentMethod === 'razorpay'
                    ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10 text-[var(--color-foreground)]'
                    : 'border-white/10 bg-[var(--color-surface)] text-gray-400'
                    }`}
                >
                  Razorpay (Online)
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('cod')}
                  className={`p-3 rounded-xl border text-sm font-medium flex items-center justify-center gap-2 cursor-pointer transition-all ${paymentMethod === 'cod'
                    ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10 text-[var(--color-foreground)]'
                    : 'border-white/10 bg-[var(--color-surface)] text-gray-400'
                    }`}
                >
                  Cash on Delivery
                </button>
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => setStep(1)}
                className="px-4 py-3.5 bg-white/10 hover:bg-white/20 text-sm font-semibold rounded-xl transition-colors cursor-pointer text-[var(--color-foreground)] disabled:opacity-50"
              >
                Back
              </button>
              <button
                type="button"
                onClick={handleCheckoutSubmit}
                disabled={loading}
                className="flex-1 py-3.5 bg-gradient-to-r from-[var(--color-primary)] to-[var(--color-primary-dark)] text-black font-bold rounded-xl transition-all shadow-lg shadow-amber-500/25 hover:opacity-90 cursor-pointer disabled:opacity-50"
              >
                {loading ? 'Processing...' : `Pay ₹${basePrice}`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}