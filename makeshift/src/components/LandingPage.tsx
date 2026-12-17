import { DEFAULT_SETTINGS, ROLES } from '../data';
import { getInitials } from '../utils';
import type { Role, SchoolSettings } from '../types';

export interface LandingPageProps {
  enter: (role?: Role) => void;
  login: () => void;
  settings?: SchoolSettings;
}

export default function LandingPage({ enter, login, settings }: LandingPageProps) {
  const profile = settings?.profile || DEFAULT_SETTINGS.profile;
  const academic = settings?.academic || DEFAULT_SETTINGS.academic;
  const schoolName = profile.schoolName || DEFAULT_SETTINGS.profile.schoolName;
  const location = profile.location || DEFAULT_SETTINGS.profile.location;
  const contactEmail = profile.contactEmail || DEFAULT_SETTINGS.profile.contactEmail;
  const headmasterName = profile.headmasterName || DEFAULT_SETTINGS.profile.headmasterName;
  const termLabel = `${academic.academicYear || '2026/27'} ${academic.currentTerm || 'Term 1'}`;

  return (
    <div className="lp-page">
      <nav className="lp-nav">
        <div className="lp-nav-inner">
          <div className="lp-brand">
            <span className="lp-brand-mark">E</span>
            <span>
              <b>EduPulse</b>
              <small className="lp-brand-sub">School management</small>
            </span>
          </div>
          <div className="lp-nav-actions">
            <button type="button" className="lp-btn secondary" onClick={login}>
              Sign in
            </button>
            <button type="button" className="lp-btn primary" onClick={() => enter('Headmaster')}>
              Explore demo
            </button>
          </div>
        </div>
      </nav>
      <main>
        <section className="lp-hero">
          <div className="lp-container">
            <span className="lp-hero-badge">Built for Ghanaian schools</span>
            <h1>
              The Operating System for <span>Ghana’s Next Generation of Schools.</span>
            </h1>
            <p className="lp-hero-sub">
              Overcoming the four core bottlenecks in Ghanaian school management with one connected
              workspace for enrolment, academics, fees, attendance, staff, and parent communication.
            </p>
            <div className="lp-hero-cta">
              <button
                type="button"
                className="lp-btn primary lg"
                onClick={() => enter('Headmaster')}
              >
                Open school dashboard
              </button>
              <button type="button" className="lp-btn secondary lg" onClick={login}>
                Sign in to a portal
              </button>
            </div>
            <div className="lp-metrics-band lp-hero-stats">
              <div>
                <span className="lp-metric-val">490+</span>
                <span className="lp-metric-title">Schools supported</span>
                <span className="lp-metric-desc">Active institutions on one platform</span>
              </div>
              <div>
                <span className="lp-metric-val">18</span>
                <span className="lp-metric-title">Core modules</span>
                <span className="lp-metric-desc">One connected school workspace</span>
              </div>
              <div>
                <span className="lp-metric-val">GHC 85M</span>
                <span className="lp-metric-title">Fees processed</span>
                <span className="lp-metric-desc">Tracked transparently in cedis</span>
              </div>
              <div>
                <span className="lp-metric-val">99.4%</span>
                <span className="lp-metric-title">Platform uptime</span>
                <span className="lp-metric-desc">Reliable access all term</span>
              </div>
              <div>
                <span className="lp-metric-val">&lt; 48 Hrs</span>
                <span className="lp-metric-title">Setup time</span>
                <span className="lp-metric-desc">Ready before the first bell</span>
              </div>
            </div>
          </div>
        </section>

        <section className="lp-section tinted">
          <div className="lp-container">
            <div className="lp-sec-head">
              <span className="lp-eyebrow">Stakeholder coverage</span>
              <h2>A Dedicated Workspace for Every Stakeholder</h2>
              <p>
                Headmasters, teachers, students, parents, and bursars see the records and actions
                that matter to them.
              </p>
            </div>
            <div className="lp-grid-4">
              {ROLES.map((r) => (
                <article className="lp-card" key={r}>
                  <div>
                    <div className="lp-icon-box">{r[0]}</div>
                    <h3>{r}</h3>
                    <p>
                      Focused records, timely updates, and the information needed to take the next
                      step.
                    </p>
                  </div>
                  <button type="button" className="lp-btn soft" onClick={() => enter(r)}>
                    Open portal
                  </button>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-section lp-dark-section">
          <div className="lp-container lp-infra-panel">
            <div>
              <span className="lp-eyebrow">National readiness</span>
              <h2>Built Specifically for Ghana’s National Educational Infrastructure</h2>
              <p>
                Work with familiar terms, classes, fee structures, and guardian relationships
                instead of forcing a generic system onto your school.
              </p>
              <ul className="lp-checklist">
                <li>Ghanaian academic terms and class levels</li>
                <li>GHS fee billing and Mobile Money reconciliation</li>
                <li>Guardian-linked student records</li>
                <li>Auditable announcements and attendance history</li>
              </ul>
            </div>
            <div className="lp-role-preview">
              <div className="lp-role-card">
                <div className="lp-report-rows">
                  <div>
                    <span>Term</span>
                    <b>{termLabel}</b>
                  </div>
                  <div>
                    <span>Students</span>
                    <b>1,284</b>
                  </div>
                  <div>
                    <span>Attendance</span>
                    <b>94.6%</b>
                  </div>
                  <div>
                    <span>Fees collected</span>
                    <b>71.8%</b>
                  </div>
                </div>
                <p className="lp-report-note">
                  One trusted record for leadership, teaching, families, and finance.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="lp-section">
          <div className="lp-container">
            <div className="lp-roles-head">
              <div>
                <span className="lp-eyebrow">School confidence</span>
                <h2>Endorsed by Ghana’s Foremost Schools</h2>
                <p>Built for the daily realities of school administration in Ghana.</p>
              </div>
              <div className="lp-accred-pills">
                <span className="lp-accred-pill">{schoolName}</span>
                <span className="lp-accred-pill">{location}</span>
              </div>
            </div>
            <div className="lp-card soft lp-quote-card">
              <p className="lp-quote">
                “EduPulse gives our leadership team one dependable view of every classroom, invoice,
                and announcement. Decisions that used to take days now take minutes.”
              </p>
              <div className="lp-author">
                <span className="lp-author-avatar">{getInitials(headmasterName)}</span>
                <div>
                  <b>{headmasterName}</b>
                  <small>Headmaster · {schoolName}</small>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="lp-section tinted">
          <div className="lp-container">
            <div className="lp-sec-head">
              <span className="lp-eyebrow">Transparent Pricing in Ghana Cedi (GHC)</span>
              <h2>Simple plans that grow with your school</h2>
              <p>
                No hidden conversion rates. Pricing is shown in the currency your school already
                uses.
              </p>
            </div>
            <div className="lp-grid-2">
              <article className="lp-card">
                <h3>Essential</h3>
                <p>Enrolment, attendance, results, and announcements for smaller schools.</p>
                <div className="lp-price">
                  GHS 18<small>/ student / term</small>
                </div>
                <ul className="lp-checklist">
                  <li>Student and staff records</li>
                  <li>Attendance and results</li>
                  <li>Parent announcements</li>
                </ul>
                <button
                  type="button"
                  className="lp-btn secondary"
                  onClick={() => enter('Headmaster')}
                >
                  Explore Essential
                </button>
              </article>
              <article className="lp-card featured">
                <span className="lp-popular-pill">Most popular</span>
                <h3>Complete</h3>
                <p>Add fees, payments, reports, and role workspaces for the whole school.</p>
                <div className="lp-price">
                  GHS 32<small>/ student / term</small>
                </div>
                <ul className="lp-checklist">
                  <li>Everything in Essential</li>
                  <li>Fee invoices and Mobile Money payments</li>
                  <li>Reports and all five portals</li>
                </ul>
                <button
                  type="button"
                  className="lp-btn primary"
                  onClick={() => enter('Headmaster')}
                >
                  Open school dashboard
                </button>
              </article>
            </div>
          </div>
        </section>

        <section className="lp-section">
          <div className="lp-container">
            <div className="lp-cta-banner">
              <div>
                <span className="lp-eyebrow">Get started</span>
                <h2>Modernize Your School Administration in Under 7 Days.</h2>
                <p>
                  Launch with a guided setup and give every stakeholder a clear place to work.
                </p>
              </div>
              <div className="lp-cta-actions">
                <button
                  type="button"
                  className="lp-btn primary lg"
                  onClick={() => enter('Headmaster')}
                >
                  Open school dashboard
                </button>
                <button type="button" className="lp-btn secondary lg" onClick={login}>
                  Sign in to a portal
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>
      <footer className="lp-footer">
        <div className="lp-container">
          <div className="lp-footer-grid">
            <div>
              <div className="lp-brand">
                <span className="lp-brand-mark">E</span>
                <span>
                  <b>EduPulse</b>
                  <small className="lp-brand-sub">School management</small>
                </span>
              </div>
              <p>One clear picture of every school workflow, built for Ghanaian schools.</p>
            </div>
            <div>
              <h4>Product</h4>
              <div className="lp-footer-links">
                <span>Students</span>
                <span>Attendance</span>
                <span>Results</span>
                <span>Fees</span>
              </div>
            </div>
            <div>
              <h4>Portals</h4>
              <div className="lp-footer-links">
                {ROLES.map((r) => (
                  <span key={r}>{r}</span>
                ))}
              </div>
            </div>
            <div>
              <h4>Contact</h4>
              <div className="lp-footer-links">
                <span>{schoolName}</span>
                <span>{location}</span>
                <span>{contactEmail}</span>
              </div>
            </div>
          </div>
          <div className="lp-accred">
            <span>Ready for every term</span>
            <div className="lp-accred-pills">
              <span className="lp-accred-pill">GHS billing</span>
              <span className="lp-accred-pill">Mobile Money</span>
              <span className="lp-accred-pill">Role based access</span>
            </div>
          </div>
          <div className="lp-footer-bottom">
            <span>© 2026 EduPulse Ghana</span>
            <span>Built for Ghanaian schools</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
