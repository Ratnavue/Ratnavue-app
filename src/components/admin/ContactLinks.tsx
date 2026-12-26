import { Mail, MessageCircle, Phone } from "lucide-react";
import { formatPhone, whatsappLink } from "@/lib/phone";

/**
 * A contact's ways in, each one tap away: the phone (to call), WhatsApp (its
 * own number, or the phone's when none is given) and email. Nothing at all
 * renders when there's nothing to show, so callers can fall back to "None".
 */
export function ContactLinks({ phone, whatsapp, email, className = "" }: { phone?: string | null; whatsapp?: string | null; email?: string | null; className?: string }) {
  const chat = whatsappLink(whatsapp || phone);
  if (!phone && !chat && !email) return null;
  return (
    <span className={`inline-flex flex-wrap items-center gap-x-3 gap-y-1 ${className}`}>
      {phone && (
        <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums text-charcoal/80 hover:text-gold-deep">
          <Phone size={12} aria-hidden className="text-charcoal/45" /> {formatPhone(phone)}
        </a>
      )}
      {chat && (
        <a href={chat} target="_blank" rel="noopener noreferrer" title={whatsapp ? formatPhone(whatsapp) : "WhatsApp"} className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100">
          <MessageCircle size={12} aria-hidden /> WhatsApp{whatsapp && whatsapp !== phone ? ` ${formatPhone(whatsapp)}` : ""}
        </a>
      )}
      {email && (
        <a href={`mailto:${email}`} className="inline-flex items-center gap-1 text-charcoal/80 [overflow-wrap:anywhere] hover:text-gold-deep">
          <Mail size={12} aria-hidden className="text-charcoal/45" /> {email}
        </a>
      )}
    </span>
  );
}
