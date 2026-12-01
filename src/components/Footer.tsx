import {FormEvent, useState} from 'react';
import {Check, Mail, Phone} from 'lucide-react';
import {
  buildGeneralInquiryMessage,
  buildWhatsAppUrl,
  CONTACT_PHONE_DISPLAY,
  CONTACT_PHONE_HREF,
} from '../utils/whatsapp';
import {WhatsAppIcon} from './WhatsAppIcon';

export function Footer() {
  const [email, setEmail] = useState('');
  const [inquiryNote, setInquiryNote] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const whatsappContactUrl = buildWhatsAppUrl(buildGeneralInquiryMessage());

  const handleConciergeSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitted(true);
    setEmail('');
    setInquiryNote('');
  };

  const scrollToSection = (href: string) => {
    const el = document.querySelector(href);
    if (el) {
      el.scrollIntoView({behavior: 'smooth'});
    }
  };

  return (
    <footer id="contact" className="bg-[#2D141C] text-[#FFF8F6] border-t border-[#E8B4BC]/20">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12 py-16 sm:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 pb-16 border-b border-[#FFF8F6]/12">
          {/* Brand Column */}
          <div className="lg:col-span-4">
            <a
              href="#home"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('#home');
              }}
              className="font-serif text-2xl tracking-[0.22em] text-[#FFFDFC]"
            >
              IA FRAGRANCE
            </a>
            <p className="mt-5 max-w-sm text-sm leading-[1.7] text-[#F9E4EA]/75">
              An independent haute parfumerie house dedicated to two enduring Extraits de Parfum—macerated in small batches and bottled with grace.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <a
                href={whatsappContactUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex min-h-[44px] items-center gap-2.5 rounded-xl border border-[#E8B4BC]/60 bg-[#3E1D27] px-5 py-2.5 text-xs font-semibold tracking-[0.14em] uppercase text-[#F7D4DC] transition-all duration-200 hover:bg-[#E8B4BC] hover:text-[#2D141C]"
              >
                <WhatsAppIcon className="h-4 w-4 transition-transform duration-200 group-hover:scale-105" />
                <span>WhatsApp Concierge</span>
              </a>
            </div>
          </div>

          {/* Navigation & Direct Contact */}
          <div className="lg:col-span-4 grid grid-cols-1 sm:grid-cols-2 gap-10">
            <div>
              <p className="text-xs font-semibold tracking-[0.18em] uppercase text-[#E8B4BC]">
                Navigation
              </p>
              <ul className="mt-5 space-y-3 text-sm text-[#F9E4EA]/82">
                <li>
                  <a
                    href="#home"
                    onClick={(e) => {
                      e.preventDefault();
                      scrollToSection('#home');
                    }}
                    className="hover:text-[#E8B4BC] transition-colors"
                  >
                    Home
                  </a>
                </li>
                <li>
                  <a
                    href="#collection"
                    onClick={(e) => {
                      e.preventDefault();
                      scrollToSection('#collection');
                    }}
                    className="hover:text-[#E8B4BC] transition-colors"
                  >
                    Collection
                  </a>
                </li>
                <li>
                  <a
                    href="#about"
                    onClick={(e) => {
                      e.preventDefault();
                      scrollToSection('#about');
                    }}
                    className="hover:text-[#E8B4BC] transition-colors"
                  >
                    About the Maison
                  </a>
                </li>
                <li>
                  <a
                    href="#contact"
                    onClick={(e) => {
                      e.preventDefault();
                      scrollToSection('#contact');
                    }}
                    className="hover:text-[#E8B4BC] transition-colors"
                  >
                    Contact
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <p className="text-xs font-semibold tracking-[0.18em] uppercase text-[#E8B4BC]">
                Contact IA Fragrance
              </p>
              <ul className="mt-5 space-y-4 text-sm text-[#F9E4EA]/82">
                <li className="flex items-start gap-2.5">
                  <Phone className="h-4 w-4 mt-0.5 text-[#E8B4BC] shrink-0" aria-hidden="true" />
                  <div>
                    <span className="block text-[11px] uppercase tracking-[0.12em] text-[#F9E4EA]/55">
                      Call Directly
                    </span>
                    <a
                      href={CONTACT_PHONE_HREF}
                      className="mt-0.5 inline-block hover:text-[#E8B4BC] transition-colors tabular-nums"
                    >
                      {CONTACT_PHONE_DISPLAY}
                    </a>
                  </div>
                </li>

                <li className="flex items-start gap-2.5">
                  <WhatsAppIcon className="h-4 w-4 mt-0.5 text-[#E8B4BC] shrink-0" />
                  <div>
                    <span className="block text-[11px] uppercase tracking-[0.12em] text-[#F9E4EA]/55">
                      WhatsApp Orders
                    </span>
                    <a
                      href={whatsappContactUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-0.5 inline-block hover:text-[#E8B4BC] transition-colors tabular-nums"
                    >
                      {CONTACT_PHONE_DISPLAY}
                    </a>
                  </div>
                </li>

                <li className="flex items-start gap-2.5">
                  <Mail className="h-4 w-4 mt-0.5 text-[#E8B4BC] shrink-0" aria-hidden="true" />
                  <div>
                    <span className="block text-[11px] uppercase tracking-[0.12em] text-[#F9E4EA]/55">
                      Email Concierge
                    </span>
                    <a
                      href="mailto:concierge@iafragrance.com"
                      className="mt-0.5 inline-block hover:text-[#E8B4BC] transition-colors break-all"
                    >
                      concierge@iafragrance.com
                    </a>
                  </div>
                </li>
              </ul>
            </div>
          </div>

          {/* Private Consultation / Dispatch Request */}
          <div className="lg:col-span-4">
            <p className="text-xs font-semibold tracking-[0.18em] uppercase text-[#E8B4BC]">
              Private Consultation
            </p>
            <p className="mt-4 text-sm leading-relaxed text-[#F9E4EA]/75">
              Request bespoke gifting details or a personal fragrance recommendation—or message us directly on WhatsApp at{' '}
              <a
                href={whatsappContactUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#F7D4DC] underline underline-offset-4 hover:text-white tabular-nums"
              >
                {CONTACT_PHONE_DISPLAY}
              </a>
              .
            </p>

            {submitted ? (
              <div className="mt-6 rounded-2xl border border-[#E8B4BC]/45 bg-[#3E1D27] p-5">
                <div className="flex items-center gap-2.5 text-sm font-medium text-[#F7D4DC]">
                  <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Concierge Inquiry Received</span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[#F9E4EA]/80">
                  Thank you. Our team will respond promptly—or message us directly on WhatsApp at {CONTACT_PHONE_DISPLAY}.
                </p>
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="mt-4 text-xs tracking-[0.14em] uppercase text-[#E8B4BC] underline underline-offset-4 cursor-pointer"
                >
                  Send Another Note
                </button>
              </div>
            ) : (
              <form onSubmit={handleConciergeSubmit} className="mt-6 space-y-3">
                <div>
                  <label htmlFor="concierge-email" className="sr-only">
                    Email address
                  </label>
                  <input
                    id="concierge-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Your email address"
                    className="w-full min-h-[44px] rounded-xl border border-[#F9E4EA]/20 bg-[#3E1D27] px-4 py-2.5 text-sm text-[#FFF8F6] placeholder:text-[#F9E4EA]/45 focus:border-[#E8B4BC] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="concierge-note" className="sr-only">
                    Message or fragrance inquiry
                  </label>
                  <input
                    id="concierge-note"
                    type="text"
                    value={inquiryNote}
                    onChange={(e) => setInquiryNote(e.target.value)}
                    placeholder="Optional note (e.g. Pink Lattafa, gift wrapping)"
                    className="w-full min-h-[44px] rounded-xl border border-[#F9E4EA]/20 bg-[#3E1D27] px-4 py-2.5 text-sm text-[#FFF8F6] placeholder:text-[#F9E4EA]/45 focus:border-[#E8B4BC] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full min-h-[44px] rounded-xl bg-[#E8B4BC] px-6 py-3 text-xs font-semibold tracking-[0.14em] uppercase text-[#2D141C] transition-colors duration-200 hover:bg-[#F5D6DD] cursor-pointer"
                >
                  Request Concierge Reply
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Quiet Copyright Bar */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#F9E4EA]/55">
          <p>© {new Date().getFullYear()} IA Fragrance. All rights reserved.</p>
          <div className="flex items-center gap-4">
            <span>Haute Parfumerie · Black Wanted &amp; Pink Lattafa</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
