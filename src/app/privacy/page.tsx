import type { Metadata } from "next";
import { PAGE_SEO } from "@/lib/seo-copy";
import { pageMetadata } from "@/lib/seo";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import Link from "@/components/ui/MarketLink";
import { CookieSettingsLink } from "@/components/layout/CookieSettingsLink";

// What the site actually does with personal data. Keep it in step with the
// code: a new cookie, outside service or kind of data collected belongs here
// too (the cookie list mirrors lib/*-shared.ts and lib/consent-shared.ts).
const LAST_UPDATED = "11 December 2026";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata({
    title: PAGE_SEO.privacy.title,
    description: PAGE_SEO.privacy.description,
  });
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="font-serif text-xl text-charcoal">{title}</h2>
      <div className="mt-2 space-y-3 text-sm leading-relaxed text-charcoal/75">{children}</div>
    </section>
  );
}

const linkClass = "text-gold-deep underline hover:text-charcoal";

const NECESSARY_COOKIES: [name: string, purpose: string, lasts: string][] = [
  ["authjs.session-token", "Keeps you signed in.", "1 hour, renewed while you browse"],
  ["ratnavue-store-choice", "Remembers whether you chose the international or the Sri Lanka store.", "1 year"],
  ["ratnavue-theme", "Remembers light or dark mode, if you picked one.", "1 year"],
  ["NEXT_LOCALE", "Remembers your language.", "1 year"],
  ["rv_lite", "Remembers whether you use the lite version.", "1 year"],
  ["rv_consent", "Remembers your answer to the cookie question.", "6 months"],
  ["ref_code", "Credits the friend whose referral link you followed.", "30 days"],
  ["sales_ref", "Credits the member of our team whose link you followed.", "1 day"],
  ["biz_invite", "Lets you join the business account you were invited to.", "30 days"],
];

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-5 pb-16 pt-10 sm:px-8">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Privacy Policy" }]} />
      <p className="text-xs uppercase tracking-widest text-gold-deep">Legal</p>
      <h1 className="mt-2 font-serif text-4xl text-charcoal">Privacy Policy</h1>
      <p className="mt-4 text-sm text-charcoal/60">
        This policy explains what personal information Ratnavue collects on our international and Sri Lanka stores,
        why, who else handles it, and the choices you have. Last updated {LAST_UPDATED}.
      </p>

      <Section title="Who We Are">
        <p>
          Ratnavue sells Ceylon gemstones and fine jewelry online. We are responsible for the personal information
          described here. You can reach us about anything in this policy through our{" "}
          <Link href="/contact" className={linkClass}>contact page</Link> or your account&apos;s message threads.
        </p>
      </Section>

      <Section title="What We Collect">
        <p>
          <strong>Your account.</strong> Your name, email address and, if you give them, your phone number and date of
          birth (used only for a birthday offer). Your password is never stored as you type it, only as a one-way
          scrambled form. If you sign in with Google, Google shares your name, email address and profile picture with
          us. Business accounts also hold the business name and registration number.
        </p>
        <p>
          <strong>Your orders.</strong> The name, phone number and address you ship to, what you bought, the price and
          how you paid. We never see or store your card number: card payments on the Sri Lanka store are handled by
          PayHere on their own secure pages.
        </p>
        <p>
          <strong>What you send us.</strong> Messages to our team, quote and gem-sourcing requests, reviews you
          write, and your cart, wishlist and rewards points.
        </p>
        <p>
          <strong>Visitor counts.</strong> To see which pages and pieces people look at, we count visits using a
          random code stored in a cookie on your device, together with the pages you open and the date. It
          doesn&apos;t include your name, email address or IP address. Visitors in the EU, EEA, UK and Switzerland
          are counted only if they agree.
        </p>
        <p>
          <strong>Security.</strong> Your IP address is used to stop repeated sign-in and sign-up attempts. The
          counters that do this are kept only briefly. Your approximate country, worked out from your IP address,
          chooses which store and colour scheme to show you first. It isn&apos;t stored.
        </p>
        <p>
          <strong>Virtual try-on.</strong> If you try jewelry on with your camera, the video is processed on your own
          device and never sent to us. To do that, your browser downloads the face-tracking software from Google and
          jsDelivr, which see your IP address the same way any website you visit does.
        </p>
      </Section>

      <Section title="How We Use It">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>To take your orders, ship them, and handle returns and refunds.</li>
          <li>To run your account, rewards points and referrals.</li>
          <li>To answer your messages and requests.</li>
          <li>To send you emails about your orders and your account, and offers such as a birthday discount.</li>
          <li>To keep the site and your account secure and prevent fraud.</li>
          <li>To understand which pieces and pages people visit, so we can improve the store.</li>
          <li>To keep the records that tax and accounting laws require.</li>
        </ul>
        <p>
          We don&apos;t sell your information, and we don&apos;t use advertising cookies or follow you across other
          websites.
        </p>
        <p>
          If you are in the EU, EEA, UK or Switzerland, our legal grounds are: carrying out our contract with you
          (orders and your account), legal obligations (accounting records), our legitimate interests in running a
          secure store and in telling our customers about offers (you can ask us to stop at any time), and your
          consent (visitor counts).
        </p>
      </Section>

      <Section title="Who Else Handles It">
        <p>We use a small number of service providers, who handle your information only to provide their service to us:</p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li><strong>Vercel</strong> hosts the website and measures page speed without cookies.</li>
          <li><strong>Supabase</strong> stores our database and uploaded files.</li>
          <li><strong>Resend</strong> sends our emails.</li>
          <li><strong>Google</strong>, only if you choose to sign in with Google.</li>
          <li><strong>PayHere</strong> takes card payments on the Sri Lanka store.</li>
          <li>
            <strong>Courier companies</strong> get your shipping name, address and phone number to deliver your order.{" "}
            <strong>17TRACK</strong> gets the tracking number to show you where it is.
          </li>
        </ul>
        <p>
          We may also share information if the law requires it, or to protect our customers or ourselves from fraud.
        </p>
      </Section>

      <Section title="Where It Is Stored">
        <p>
          Our database is stored in Japan, and our providers may handle information in other countries, including the
          United States. When information from the EU, EEA, UK or Switzerland is handled outside those places, we rely
          on the safeguards our providers offer for that, such as the European Commission&apos;s standard contractual
          clauses.
        </p>
      </Section>

      <Section title="Cookies">
        <p>
          A cookie is a small file a website stores in your browser. These are needed for the site to work, and are
          always on:
        </p>
        <CookieTable rows={NECESSARY_COOKIES} />
        <p>This one is for visitor counts only, and is set only if you allow it where consent is required:</p>
        <CookieTable rows={[["rv_vid", "A random code used to count visitors without knowing who they are.", "1 year"]]} />
        <p>
          You can change your answer at any time in <CookieSettingsLink className={linkClass} />. That link is also
          at the bottom of every page. Choosing &ldquo;Only necessary&rdquo; deletes the visitor-count cookie.
        </p>
      </Section>

      <Section title="How Long We Keep It">
        <p>
          We keep your account information while your account is open. Orders, and the details needed to account
          for them, are kept for as long as tax and accounting laws require. Messages stay with the order or request
          they belong to. Visitor counts don&apos;t identify you, and are kept to compare visits over time.
        </p>
      </Section>

      <Section title="Your Choices and Rights">
        <p>
          You can see and update most of your details in <Link href="/account" className={linkClass}>your account</Link>.
          You can also ask us to:
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>send you a copy of the personal information we hold about you;</li>
          <li>correct anything that is wrong;</li>
          <li>delete your information, apart from what we must keep by law, such as order records;</li>
          <li>stop using it for a purpose you object to, or stop sending offer emails.</li>
        </ul>
        <p>
          To ask, use our <Link href="/contact" className={linkClass}>contact page</Link>. We&apos;ll reply within one
          month. If you are in the EU, EEA, UK or Switzerland, you can also complain to your local data protection
          authority.
        </p>
      </Section>

      <Section title="Children">
        <p>Our stores are not meant for children under 16, and we don&apos;t knowingly collect their information.</p>
      </Section>

      <Section title="Changes to This Policy">
        <p>
          We&apos;ll update this policy when what we collect or how we use it changes, and change the date at the
          top.
        </p>
      </Section>
    </div>
  );
}

function CookieTable({ rows }: { rows: [string, string, string][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="text-xs uppercase tracking-wide text-charcoal/55">
            <th className="py-2 pr-4 font-normal">Cookie</th>
            <th className="py-2 pr-4 font-normal">What it does</th>
            <th className="py-2 font-normal">Lasts</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, purpose, lasts]) => (
            <tr key={name} className="border-t border-border-subtle align-top">
              <td className="py-2 pr-4 font-mono text-xs text-charcoal">{name}</td>
              <td className="py-2 pr-4">{purpose}</td>
              <td className="whitespace-nowrap py-2">{lasts}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
