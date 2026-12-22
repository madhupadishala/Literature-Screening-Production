import { AccountAccess } from "./_access/AccountAccess";
import styles from "./_access/access.module.css";

export default function Page() {
  return <div className={styles.screen}>
    <header className={styles.bar}>
      <strong>ClinixAI</strong><span>Nexus PV</span>
      <div><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true">
        <rect x="3.5" y="7" width="9" height="7"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2M8 10v2"/>
      </svg> Secure access</div>
    </header>
    <main className={styles.center}>
      <div className={styles.card}>
        <div className={styles.product}>
          <p>Nexus PV</p>Operating System
          <svg className={styles.orbit} viewBox="0 0 360 300" aria-hidden="true">
            <defs>
              <pattern id="grid" width="28" height="28" patternUnits="userSpaceOnUse">
                <path d="M0 28V0H28" fill="none" stroke="currentColor" opacity=".25"/>
              </pattern>
            </defs>
            <rect width="360" height="300" fill="url(#grid)"/>
            <g fill="none" stroke="currentColor" strokeWidth=".75" transform="translate(192 165) rotate(-32)">
              {Array.from({length: 48}, (_, i) => <ellipse key={i} rx="148" ry="58"
                transform={`rotate(${i * 2.4 - 54}) translate(${i * 1.85 - 42} 0)`} opacity=".72"/>)}
            </g>
            <path d="M22 84h12m-6-6v12M302 224h12m-6-6v12" stroke="currentColor"/>
          </svg>
        </div>
        <AccountAccess />
      </div>
    </main>
    <footer className={styles.footer}>© {new Date().getFullYear()} ClinixAI<span>Authorized users only</span></footer>
  </div>;
}
