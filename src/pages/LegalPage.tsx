import { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Home, ShieldCheck, FileText, ExternalLink } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BrandTitle, EagleEmblem } from '../components/Logo';

const UPDATED = 'December 30, 2026';
const ISSUES_URL = 'https://github.com/theodoresevil411-spec/presidentlouieai/issues';

function LegalShell({ kind, title, lede, children }: { kind: 'privacy' | 'terms'; title: string; lede: string; children: ReactNode }) {
  const { user } = useApp();
  return (
    <div className="legal-page">
      <div className="legal-bg" aria-hidden="true" />
      <header className="legal-top">
        <Link to="/" className="legal-brand" aria-label="President Louie AI home"><EagleEmblem size={34} /><BrandTitle size={22} compact /></Link>
        <div className="legal-top-links">
          <Link to="/privacy" className={kind === 'privacy' ? 'chip active' : 'chip'}><ShieldCheck size={13} /> Privacy Policy</Link>
          <Link to="/terms" className={kind === 'terms' ? 'chip active' : 'chip'}><FileText size={13} /> Terms of Use</Link>
        </div>
      </header>
      <main className="legal-card card">
        <div className="eyebrow">Debate University · Public site</div>
        <h1 className="legal-title">{title}</h1>
        <p className="legal-lede">{lede}</p>
        <div className="legal-updated">Last updated: {UPDATED}</div>
        <div className="legal-body">{children}</div>
        <div className="legal-actions">
          <Link to={user ? '/home' : '/'} className="btn btn-primary"><Home size={15} /> {user ? 'Back to Home' : 'Back to sign in'}</Link>
          <Link to="/" className="btn btn-ghost"><ArrowLeft size={15} /> Home</Link>
          <a className="btn btn-ghost" href={ISSUES_URL} target="_blank" rel="noreferrer noopener"><ExternalLink size={15} /> Report a problem</a>
        </div>
      </main>
      <footer className="legal-foot">
        <span>PRESIDENT LOUIE AI</span>
        <span className="dot-sep">•</span>
        <Link to="/privacy">Privacy Policy</Link>
        <span className="dot-sep">•</span>
        <Link to="/terms">Terms of Use</Link>
      </footer>
    </div>
  );
}

export function LegalPage({ kind }: { kind: 'privacy' | 'terms' }) {
  return kind === 'terms' ? <TermsPage /> : <PrivacyPage />;
}

export function PrivacyPage() {
  return (
    <LegalShell kind="privacy" title="Privacy Policy" lede="This page explains what President Louie AI stores, why it stores it, and how you can remove it. It is written in plain language.">
      <section>
        <h2>The short version</h2>
        <ul>
          <li>We do not sell your data. There are no ads and no third-party tracking scripts.</li>
          <li>Your account, progress, and saved work stay in the site's own database.</li>
          <li>You can delete your account and all of your data from your Profile page.</li>
        </ul>
      </section>
      <section>
        <h2>What we store</h2>
        <ul>
          <li><strong>Account details:</strong> your username, display name, and a hashed password. The password is stored with bcrypt and is never shown to anyone. A recovery code, if you save one, is also stored as a hash.</li>
          <li><strong>Learning data:</strong> lesson progress, quiz and check scores, skill level, streak, achievements, and daily challenge status.</li>
          <li><strong>Your work:</strong> saved arguments, notes, responses, debate analyses, practice sessions, history, whiteboard diagrams, and assistant chat messages.</li>
          <li><strong>Basic activity:</strong> last login time, device type (web, phone, or desktop), and activity records such as "lesson mastered".</li>
          <li><strong>On your device only:</strong> settings like voice choice, sound preference, explored Big 100 cards, and best Rapid Fire scores are kept in your browser's local storage. They are not sent to the server.</li>
        </ul>
      </section>
      <section>
        <h2>Cookies</h2>
        <p>We use one cookie, <code>louie_session</code>, to keep you signed in for up to 7 days. It is HTTP-only and is marked secure on the hosted site. We do not use advertising or tracking cookies.</p>
      </section>
      <section>
        <h2>AI answers and voice</h2>
        <ul>
          <li>The site owner chooses which AI provider runs answers. When no external provider is connected, answers come from the built-in reasoning engine on the site's server.</li>
          <li>When an external AI provider is connected, the text you send for analysis or chat can be sent to that provider to create the answer.</li>
          <li>Microphone buttons work only when you press them. On the website, your browser may use its own speech service. When the site transcribes audio, the clip goes to the server and, if a transcription provider is configured, to that provider. Clips are used to make text and are not saved as recordings.</li>
        </ul>
      </section>
      <section>
        <h2>Who can see your data</h2>
        <ul>
          <li>You can see and manage your own data in the app. The Export Center lets you download it as JSON, CSV, or Markdown.</li>
          <li>The site owner can view account details and progress in the Owner Panel for administration. Passwords and recovery codes are never shown, even to the owner.</li>
          <li>Hosting providers (Cloudflare Pages for the website and Railway for the API and database) process requests so the site can run.</li>
        </ul>
      </section>
      <section>
        <h2>Your choices</h2>
        <ul>
          <li><strong>Delete one item:</strong> remove saved arguments, notes, history entries, practice sessions, and diagrams in the app.</li>
          <li><strong>Delete your account:</strong> open <Link to="/profile">Profile</Link> and use <strong>Delete account</strong>. This removes your account and all of your stored data. It cannot be undone.</li>
          <li><strong>Sign out other devices:</strong> change your password in Profile. Other sessions are signed out.</li>
        </ul>
      </section>
      <section>
        <h2>Children</h2>
        <p>The site is a general learning tool. If you are under 13, use it with a parent or guardian.</p>
      </section>
      <section>
        <h2>Changes and contact</h2>
        <p>This policy may change when the site changes. The date at the top shows the latest version. Questions or requests? Open an issue at the project's public help page: <a href={ISSUES_URL} target="_blank" rel="noreferrer noopener">GitHub Issues</a>.</p>
      </section>
    </LegalShell>
  );
}

export function TermsPage() {
  return (
    <LegalShell kind="terms" title="Terms of Use" lede="These are the basic rules for using President Louie AI. Use the site only if you agree to them.">
      <section>
        <h2>What this site is</h2>
        <p>President Louie AI is a free learning site for logic, debate, philosophy, and argument skills. Lessons, quizzes, practice debates, and the AI assistant are for education and practice. They are not legal, medical, or financial advice.</p>
      </section>
      <section>
        <h2>AI answers can be wrong</h2>
        <p>Answers from the assistant and the debate tools can be incomplete or wrong. Check important claims before you rely on them. When you use an argument in a real debate or competition, follow that event's rules.</p>
      </section>
      <section>
        <h2>Your account</h2>
        <ul>
          <li>Give true information and keep your password and recovery code private. You are responsible for what happens under your account.</li>
          <li>One person, one account. Do not create accounts to spam or abuse the site.</li>
          <li>You can delete your account at any time from your Profile page.</li>
        </ul>
      </section>
      <section>
        <h2>Be fair</h2>
        <p>Do not use the site to break the law, harm others, upload malware, probe or attack the servers, or overload the service. The site owner can remove content or disable accounts that break these rules.</p>
      </section>
      <section>
        <h2>Your content</h2>
        <p>Arguments, notes, and diagrams that you write are yours. You give the site permission to store and show them to you so the features work. Lesson text, quizzes, artwork, and software belong to the site owner. Do not copy them to sell them or republish them as your own.</p>
      </section>
      <section>
        <h2>Free service, no warranty</h2>
        <p>The site is provided "as is" and free of charge. It may change, pause, or stop at any time. The owner is not liable for lost data, lost progress, or damages from using the site. Keep your own copy of important work with the Export Center.</p>
      </section>
      <section>
        <h2>Changes and contact</h2>
        <p>These terms may change as the site changes. The date at the top shows the latest version. Questions? Open an issue at the project's public help page: <a href={ISSUES_URL} target="_blank" rel="noreferrer noopener">GitHub Issues</a>.</p>
      </section>
    </LegalShell>
  );
}
