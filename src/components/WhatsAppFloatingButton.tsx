import {buildGeneralInquiryMessage, buildWhatsAppUrl} from '../utils/whatsapp';
import {WhatsAppIcon} from './WhatsAppIcon';

export function WhatsAppFloatingButton() {
  const href = buildWhatsAppUrl(buildGeneralInquiryMessage());

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Contact IA Fragrance on WhatsApp (03143305627)"
      title="Chat on WhatsApp · 03143305627"
      className="group fixed bottom-5 right-5 sm:bottom-7 sm:right-7 z-30 inline-flex h-[52px] items-center gap-2.5 rounded-full border border-[#E8B4BC]/80 bg-[#3E1D27]/95 px-4 sm:px-5 text-[#F9E4EA] shadow-[0_14px_30px_-10px_rgba(62,29,39,0.45)] backdrop-blur-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-[#B5536B] hover:bg-[#B5536B] hover:text-white"
    >
      <WhatsAppIcon className="h-5 w-5 shrink-0 transition-transform duration-200 group-hover:scale-105" />
      <span className="hidden sm:inline text-xs font-semibold tracking-[0.14em] uppercase whitespace-nowrap">
        WhatsApp
      </span>
    </a>
  );
}
