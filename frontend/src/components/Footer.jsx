import React from 'react';
import { Link } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { isDemoModeEnabled } from '../utils/demoAccounts';

const Footer = () => {
  const demoEnabled = isDemoModeEnabled();

  return (
    <footer className="mt-10 border-t border-slate-800/80 bg-slate-950 text-slate-200">
      <div className="container mx-auto px-6 py-8 lg:py-10">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-6 lg:gap-8">
          <div className="col-span-2">
            <div className="flex items-center gap-2.5 mb-2.5">
              <div className="font-display text-2xl font-extrabold tracking-tight text-white">
                OrionCart
              </div>
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                Hyperlocal
              </span>
            </div>
            <p className="text-xs sm:text-sm leading-relaxed text-slate-400 max-w-sm">
              Connecting neighborhood stores with fast express delivery, split-shop checkout, real-time dispatch, and outbox-backed fulfillment.
            </p>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-2.5">Marketplace</h4>
            <ul className="text-xs sm:text-sm text-slate-400 space-y-1.5">
              <li><Link to="/discover" className="hover:text-white transition-colors">Discover nearby</Link></li>
              <li><Link to="/products" className="hover:text-white transition-colors">Browse catalog</Link></li>
              <li><Link to="/cart" className="hover:text-white transition-colors">Cart &amp; checkout</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-2.5">Portals &amp; Ops</h4>
            <ul className="text-xs sm:text-sm text-slate-400 space-y-1.5">
              <li><Link to="/seller" className="hover:text-white transition-colors">Seller dashboard</Link></li>
              <li><Link to="/driver" className="hover:text-white transition-colors">Driver dispatch</Link></li>
              <li><Link to="/admin" className="hover:text-white transition-colors">Admin &amp; Event Outbox</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-2.5">Account</h4>
            <ul className="text-xs sm:text-sm text-slate-400 space-y-1.5">
              <li><Link to="/account#orders" className="hover:text-white transition-colors">Order tracking &amp; disputes</Link></li>
              <li><Link to="/account#wishlist" className="hover:text-white transition-colors">Rewards &amp; wishlist</Link></li>
              <li><Link to="/account#rewards" className="hover:text-white transition-colors">Loyalty &amp; referrals</Link></li>
            </ul>
          </div>
        </div>

        <div className="border-t border-slate-800 mt-6 pt-5 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-1 text-slate-400 text-xs">
            <span>© {new Date().getFullYear()} OrionCart</span>
            <span className="hidden md:inline text-slate-500">Modular Monolith + Notification Microservice</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-white/5 px-2.5 py-1 text-[11px] text-slate-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
              Fulfillment Ready
            </span>
            {demoEnabled && (
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('openDemoGuide'))}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/15 px-3 py-1.5 text-xs font-semibold text-indigo-200 hover:bg-indigo-500/25 transition-colors"
              >
                <Sparkles size={12} />
                Recruiter Demo
              </button>
            )}
            <Link
              to="/discover"
              className="rounded-lg border border-slate-800 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10 transition-colors"
            >
              Explore Nearby
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
