import React, { useEffect } from "react";
import { Link } from "react-router-dom";
import { useCart } from "@/contexts/CartContext";
import { CheckCircle2 } from "lucide-react";

const Success = () => {
  const { clearCart } = useCart();

  // This page only thanks the shopper. It must not mark the order as paid:
  // anyone can open /success?order_id=… by hand, so the address is no proof
  // that Stripe took any money. An order becomes "Paid" when the admin sees the
  // payment in Stripe (or, once it exists, from a Stripe webhook on the server).
  useEffect(() => {
    clearCart();
  }, [clearCart]);

  return (
    <div className="min-h-screen flex flex-col bg-white text-black font-sans selection:bg-black selection:text-white items-center justify-center">
      <div className="w-full max-w-md mx-auto px-6 py-12 text-center flex flex-col items-center">
        <CheckCircle2 size={48} className="text-black mb-6" strokeWidth={1.5} />
        <h1 className="text-xl font-bold tracking-widest uppercase mb-4">Payment Successful</h1>
        <p className="text-sm text-[#555] mb-10">
          Thank you for your order! Your payment was processed successfully. 
          We'll send you an email confirmation shortly.
        </p>
        <Link 
          to="/"
          className="bg-black text-white px-8 py-4 text-[11px] font-bold tracking-widest uppercase hover:bg-[#222] transition-colors"
        >
          Continue Shopping
        </Link>
      </div>
    </div>
  );
};

export default Success;
