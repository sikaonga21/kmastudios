import { useEffect } from "react";
import { Link } from "react-router";
import { useSite } from "../context/SiteData";
import { PaymentDetails } from "../components/PaymentDetails";
import { WhatsAppIcon } from "../components/WhatsAppIcon";
import { whatsappLink } from "../lib/links";

export function PayPage() {
  const { settings } = useSite();

  useEffect(() => {
    document.title = `Make a payment · ${settings.name}`;
  }, [settings.name]);

  return (
    <div className="narrow">
      <header className="page-head">
        <p className="eyebrow">Payments</p>
        <h1>Make a payment</h1>
        <p>{settings.depositNote}</p>
      </header>

      <PaymentDetails methods={settings.paymentMethods} />

      <section className="panel pay-steps">
        <h2>How it works</h2>
        <ol>
          <li>
            <Link to="/book">Book your date</Link> to get a booking reference (it looks like <strong>KMA-7F3K2</strong>).
          </li>
          <li>Pay with any option above and use your booking reference as the payment reference.</li>
          <li>Send your proof of payment to us on WhatsApp. We'll confirm your date.</li>
        </ol>
        <a
          className="btn btn-whatsapp btn-lg"
          href={whatsappLink(settings, `Hi ${settings.name}, here is my proof of payment. My booking reference is: `)}
          target="_blank"
          rel="noreferrer"
        >
          <WhatsAppIcon /> Send proof of payment
        </a>
      </section>
    </div>
  );
}
