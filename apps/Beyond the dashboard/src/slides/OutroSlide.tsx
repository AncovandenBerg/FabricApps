import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

const LINKEDIN_URL = 'https://www.linkedin.com/in/ancovandenberg/';

export function OutroSlide() {
  const [qr, setQr] = useState('');

  useEffect(() => {
    void QRCode.toDataURL(LINKEDIN_URL, {
      width: 480,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0b2e22', light: '#f7f9f7' },
    }).then(setQr);
  }, []);

  return (
    <div className="outro-slide">
      <div className="snow" aria-hidden="true">
        {Array.from({ length: 40 }, (_, i) => (
          <span
            key={i}
            style={{
              left: `${(i * 41) % 100}%`,
              animationDuration: `${9 + ((i * 7) % 10)}s`,
              animationDelay: `${-((i * 11) % 14)}s`,
              fontSize: `${14 + ((i * 5) % 20)}px`,
            }}
          >
            ❄
          </span>
        ))}
      </div>
      <div className="outro-text">
        <p className="eyebrow">★ Christmas Lightning Talks</p>
        <h1>Thank you!</h1>
        <h2>Enjoy the holidays 🎄</h2>
      </div>
      <div className="outro-qr">
        {qr && <img src={qr} alt="QR code: LinkedIn profile" />}
        <p>Let&rsquo;s connect on LinkedIn</p>
        <small>linkedin.com/in/ancovandenberg</small>
      </div>
    </div>
  );
}
