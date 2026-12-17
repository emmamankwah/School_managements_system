import { useMemo } from 'react';
import { DEFAULT_SETTINGS, NAV_BY_ROLE } from '../data';
import {
  computeRate,
  formatCurrency,
  parseCurrency,
  parsePercent,
  safeNumber,
} from '../utils';
import type { EduPulseDb, PortalPage, Role, SchoolSettings } from '../types';

export interface DashboardViewProps {
  go: (target: PortalPage) => void;
  role: Role;
  db: EduPulseDb;
  settings?: SchoolSettings;
}

interface QuickAction {
  label: string;
  target: PortalPage;
  primary?: boolean;
}

interface ChartPoint {
  label: string;
  value: number;
}

export default function DashboardView({ go, role, db, settings }: DashboardViewProps) {
  const profile = settings?.profile || DEFAULT_SETTINGS.profile;
  const academic = settings?.academic || DEFAULT_SETTINGS.academic;
  const finance = settings?.finance || DEFAULT_SETTINGS.finance;

  const schoolName = profile.schoolName || DEFAULT_SETTINGS.profile.schoolName;
  const currencyCode = finance.currencyCode || 'GHS';
  const termSubtitle = `${academic.currentTerm || 'Term 1'} · ${academic.academicYear || '2026/27'} academic year`;
  const greetingName =
    role === 'Headmaster'
      ? profile.headmasterName || DEFAULT_SETTINGS.profile.headmasterName
      : role === 'Bursar'
        ? profile.bursarName || DEFAULT_SETTINGS.profile.bursarName
        : role;

  const metrics = useMemo(() => {
    const students = Array.isArray(db?.students) ? db.students : [];
    const teachers = Array.isArray(db?.teachers) ? db.teachers : [];
    const attendance = Array.isArray(db?.attendance) ? db.attendance : [];
    const results = Array.isArray(db?.results) ? db.results : [];
    const fees = Array.isArray(db?.fees) ? db.fees : [];
    const payments = Array.isArray(db?.payments) ? db.payments : [];
    const announcements = Array.isArray(db?.announcements) ? db.announcements : [];
    const calendar = Array.isArray(db?.calendar) ? db.calendar : [];

    // Overall finance
    let expectedFees = 0;
    let collectedFees = 0;
    let outstandingFees = 0;
    for (const f of fees) {
      const amt = parseCurrency(f?.amount);
      const paid = parseCurrency(f?.paid);
      const bal =
        f?.balance !== undefined && f?.balance !== ''
          ? parseCurrency(f?.balance)
          : Math.max(0, amt - paid);
      expectedFees += amt;
      collectedFees += paid;
      outstandingFees += bal;
    }
    const feeCollectionRate = computeRate(collectedFees, expectedFees);

    // Attendance
    let presentCount = 0;
    for (const a of attendance) {
      if (/^present$/i.test(String(a?.status || ''))) presentCount += 1;
    }
    const attendanceRate = attendance.length
      ? computeRate(presentCount, attendance.length)
      : students.length
        ? Math.round(
            (students.reduce((acc, s) => acc + parsePercent(s?.attendance), 0) / students.length) *
              10,
          ) / 10
        : 0;

    // Results
    let scoreSum = 0;
    let passCount = 0;
    const passThreshold = safeNumber(academic?.thresholds?.D, 50);
    for (const r of results) {
      const total = safeNumber(r?.total, safeNumber(r?.ca, 0) + safeNumber(r?.exam, 0));
      scoreSum += total;
      if (total >= passThreshold) passCount += 1;
    }
    const avgScore = results.length ? Math.round((scoreSum / results.length) * 10) / 10 : 0;
    const passRate = computeRate(passCount, results.length);

    // Payments
    let successfulPayments = 0;
    let paymentVolume = 0;
    for (const p of payments) {
      if (/^successful$/i.test(String(p?.status || ''))) {
        successfulPayments += 1;
        paymentVolume += parseCurrency(p?.amount);
      }
    }

    // Student / Parent scoped helpers
    const studentName = 'Ama Serwaa Mensah';
    const childNames = ['Ama Serwaa Mensah', 'Kofi Asante'];
    const myResults = results.filter((r) => r?.name === studentName);
    const myAvgScore = myResults.length
      ? Math.round(
          (myResults.reduce(
            (acc, r) => acc + safeNumber(r?.total, safeNumber(r?.ca, 0) + safeNumber(r?.exam, 0)),
            0,
          ) /
            myResults.length) *
            10,
        ) / 10
      : 0;
    const myAtt = attendance.filter((a) => a?.name === studentName);
    const myAttRate = myAtt.length
      ? computeRate(
          myAtt.filter((a) => /^present$/i.test(String(a?.status || ''))).length,
          myAtt.length,
        )
      : parsePercent(students.find((s) => s?.name === studentName)?.attendance || 96);

    const familyStudents = students.filter((s) => childNames.includes(s?.name));
    const familyAtt = attendance.filter((a) => childNames.includes(a?.name));
    const familyAttRate = familyAtt.length
      ? computeRate(
          familyAtt.filter((a) => /^present$/i.test(String(a?.status || ''))).length,
          familyAtt.length,
        )
      : familyStudents.length
        ? Math.round(
            (familyStudents.reduce((acc, s) => acc + parsePercent(s?.attendance), 0) /
              familyStudents.length) *
              10,
          ) / 10
        : 0;

    const familyFees = fees.filter((f) => childNames.includes(f?.name));
    const familyOutstanding = familyFees.reduce((acc, f) => {
      const amt = parseCurrency(f?.amount);
      const paid = parseCurrency(f?.paid);
      const bal =
        f?.balance !== undefined && f?.balance !== ''
          ? parseCurrency(f?.balance)
          : Math.max(0, amt - paid);
      return acc + bal;
    }, 0);

    // Role-scoped chart series
    const chartPoints: ChartPoint[] = [];
    if (role === 'Bursar') {
      const feeBuckets = new Map<string, { expected: number; collected: number }>();
      for (const f of fees) {
        const cls = String(f?.class || 'General').trim() || 'General';
        const prev = feeBuckets.get(cls) || { expected: 0, collected: 0 };
        prev.expected += parseCurrency(f?.amount);
        prev.collected += parseCurrency(f?.paid);
        feeBuckets.set(cls, prev);
      }
      for (const [label, data] of feeBuckets.entries()) {
        const value = computeRate(data.collected, data.expected);
        chartPoints.push({ label, value: Math.min(100, Math.max(0, value)) });
      }
    } else {
      const scoreBuckets = new Map<string, { sum: number; count: number }>();
      const scopedResults =
        role === 'Student'
          ? myResults
          : role === 'Parent / Guardian'
            ? results.filter((r) => childNames.includes(r?.name))
            : results;
      for (const r of scopedResults) {
        const key = String(r?.subject || r?.class || 'General').trim() || 'General';
        const prev = scoreBuckets.get(key) || { sum: 0, count: 0 };
        prev.sum += safeNumber(r?.total, safeNumber(r?.ca, 0) + safeNumber(r?.exam, 0));
        prev.count += 1;
        scoreBuckets.set(key, prev);
      }
      for (const [label, data] of scoreBuckets.entries()) {
        const value = data.count > 0 ? Math.round((data.sum / data.count) * 10) / 10 : 0;
        chartPoints.push({ label, value: Math.min(100, Math.max(0, value)) });
      }
    }

    // Feed from live announcements & calendar
    const feed = [
      ...announcements.slice(0, 3).map((a, idx) => ({
        id: `an-${a.id || idx}`,
        title: String(a?.name || 'School announcement'),
        detail: `${a?.audience || 'Whole school'} · ${a?.status || 'Published'}`,
        time: String(a?.date || 'Recent'),
        kind: 'Announcement' as const,
      })),
      ...calendar.slice(0, 2).map((ev, idx) => ({
        id: `ev-${ev.id || idx}`,
        title: String(ev?.name || 'School event'),
        detail: `${ev?.type || 'Calendar'} · ${ev?.audience || 'All students'}`,
        time: String(ev?.date || 'Upcoming'),
        kind: 'Event' as const,
      })),
    ].slice(0, 5);

    return {
      studentsCount: students.length,
      teachersCount: teachers.length,
      attendanceRate,
      expectedFees,
      collectedFees,
      outstandingFees,
      feeCollectionRate,
      avgScore,
      passRate,
      successfulPayments,
      paymentVolume,
      myAvgScore,
      myAttRate,
      myLatestGrade: myResults[0]?.grade || '—',
      familyChildrenCount: familyStudents.length,
      familyAttRate,
      familyOutstanding,
      upcomingEventsCount: calendar.length,
      announcementsCount: announcements.length,
      chartPoints: chartPoints.slice(0, 8),
      feed,
    };
  }, [db, role, academic]);

  const cards = useMemo(() => {
    if (role === 'Bursar') {
      return [
        {
          label: 'Expected fees',
          value: formatCurrency(metrics.expectedFees, currencyCode),
          note: `${(db?.fees || []).length} term invoices`,
        },
        {
          label: 'Fees collected',
          value: formatCurrency(metrics.collectedFees, currencyCode),
          note: `${metrics.feeCollectionRate}% collection rate`,
        },
        {
          label: 'Outstanding',
          value: formatCurrency(metrics.outstandingFees, currencyCode),
          note: 'Pending clearance',
        },
        {
          label: 'Successful payments',
          value: String(metrics.successfulPayments),
          note: formatCurrency(metrics.paymentVolume, currencyCode),
        },
      ];
    }
    if (role === 'Teacher') {
      return [
        {
          label: 'Students',
          value: metrics.studentsCount.toLocaleString(),
          note: 'Active enrolments',
        },
        {
          label: 'Attendance rate',
          value: `${metrics.attendanceRate}%`,
          note: 'Recorded sessions',
        },
        {
          label: 'Avg assessment score',
          value: `${metrics.avgScore}%`,
          note: `${metrics.passRate}% pass rate`,
        },
        {
          label: 'Upcoming events',
          value: String(metrics.upcomingEventsCount),
          note: 'School calendar',
        },
      ];
    }
    if (role === 'Student') {
      return [
        {
          label: 'My attendance',
          value: `${metrics.myAttRate}%`,
          note: 'Current term',
        },
        {
          label: 'My average score',
          value: `${metrics.myAvgScore}%`,
          note: 'Recorded subjects',
        },
        {
          label: 'Latest grade',
          value: String(metrics.myLatestGrade),
          note: `Pass mark ${academic?.thresholds?.D ?? 50}%`,
        },
        {
          label: 'Upcoming events',
          value: String(metrics.upcomingEventsCount),
          note: 'Academic calendar',
        },
      ];
    }
    if (role === 'Parent / Guardian') {
      return [
        {
          label: 'Linked children',
          value: String(metrics.familyChildrenCount),
          note: 'Active students',
        },
        {
          label: 'Children attendance',
          value: `${metrics.familyAttRate}%`,
          note: 'Family term rate',
        },
        {
          label: 'Outstanding balance',
          value: formatCurrency(metrics.familyOutstanding, currencyCode),
          note: 'Family fee summary',
        },
        {
          label: 'Announcements',
          value: String(metrics.announcementsCount),
          note: 'Published notices',
        },
      ];
    }
    return [
      {
        label: 'Students',
        value: metrics.studentsCount.toLocaleString(),
        note: 'Active enrolments',
      },
      {
        label: 'Staff members',
        value: metrics.teachersCount.toLocaleString(),
        note: 'Teaching faculty',
      },
      {
        label: 'Attendance rate',
        value: `${metrics.attendanceRate}%`,
        note: `${metrics.passRate}% academic pass rate`,
      },
      {
        label: 'Fees collected',
        value: `${metrics.feeCollectionRate}%`,
        note: formatCurrency(metrics.collectedFees, currencyCode),
      },
    ];
  }, [role, metrics, currencyCode, db, academic]);

  const allowedNav = NAV_BY_ROLE[role] || [];
  const quickActions = useMemo(() => {
    const candidatesByRole: Record<Role, QuickAction[]> = {
      Headmaster: [
        { label: 'View students', target: 'Students', primary: true },
        { label: 'Open reports', target: 'Reports' },
        { label: 'School settings', target: 'Settings' },
        { label: 'Announcements', target: 'Announcements' },
      ],
      Bursar: [
        { label: 'Fee invoices', target: 'Fees', primary: true },
        { label: 'Payments', target: 'Payments' },
        { label: 'Financial reports', target: 'Reports' },
      ],
      Teacher: [
        { label: 'My classes', target: 'My Classes', primary: true },
        { label: 'Attendance', target: 'Attendance' },
        { label: 'Results', target: 'Results' },
      ],
      Student: [
        { label: 'My results', target: 'My Results', primary: true },
        { label: 'My attendance', target: 'My Attendance' },
        { label: 'Calendar', target: 'Calendar' },
      ],
      'Parent / Guardian': [
        { label: 'My children', target: 'My Children', primary: true },
        { label: 'Fee statements', target: 'Fees' },
        { label: 'Announcements', target: 'Announcements' },
      ],
    };
    return (candidatesByRole[role] || []).filter((item) => allowedNav.includes(item.target));
  }, [role, allowedNav]);

  const svgChart = useMemo(() => {
    const pts: ChartPoint[] = metrics.chartPoints.length
      ? metrics.chartPoints
      : [
          { label: 'Wk 1', value: 72 },
          { label: 'Wk 2', value: 78 },
          { label: 'Wk 3', value: 81 },
          { label: 'Wk 4', value: 85 },
        ];
    const width = 600;
    const height = 190;
    const padX = 28;
    const padY = 20;
    const innerW = width - padX * 2;
    const innerH = height - padY * 2;

    const coords = pts.map((pt, idx) => {
      const x =
        pts.length === 1
          ? width / 2
          : Math.round((padX + (idx / (pts.length - 1)) * innerW) * 10) / 10;
      const y = Math.round((padY + innerH - (pt.value / 100) * innerH) * 10) / 10;
      return {
        ...pt,
        x,
        y,
        leftPct: Math.round((x / width) * 10000) / 100,
        topPct: Math.round((y / height) * 10000) / 100,
      };
    });

    const polyline = coords.map((c) => `${c.x},${c.y}`).join(' ');
    const areaPath =
      coords.length > 1
        ? `M ${coords[0].x},${height - padY} L ${coords.map((c) => `${c.x},${c.y}`).join(' L ')} L ${coords[coords.length - 1].x},${height - padY} Z`
        : '';

    return { coords, polyline, areaPath, width, height, padY };
  }, [metrics.chartPoints]);

  const chartTitle =
    role === 'Bursar'
      ? 'Fee collection by class (%)'
      : role === 'Student'
        ? 'My subject performance (%)'
        : role === 'Parent / Guardian'
          ? 'Children subject performance (%)'
          : 'Academic performance trend (%)';

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">
            {schoolName} · {academic.academicYear || '2026/27'} {academic.currentTerm || 'Term 1'}
          </div>
          <h1>Good morning, {greetingName}</h1>
          <p>Here is what is happening at {schoolName} today.</p>
        </div>
      </div>

      <div className="kpis">
        {cards.map((card) => (
          <div className="kpi" key={card.label}>
            <div className="kpi-top">
              <span>{card.label}</span>
              <span className="kpi-icon" aria-hidden="true">
                ↗
              </span>
            </div>
            <div className="kpi-value">{card.value}</div>
            <div className="kpi-note">
              <span className="positive">{card.note}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="grid-main">
        <section className="card">
          <div className="card-head">
            <div>
              <h2>{chartTitle}</h2>
              <p>{termSubtitle}</p>
            </div>
            <div className="legend">
              <span>
                <i />
                {role === 'Bursar' ? 'Collection %' : 'Avg score %'}
              </span>
            </div>
          </div>
          <div className="chart">
            <svg
              viewBox={`0 0 ${svgChart.width} ${svgChart.height}`}
              preserveAspectRatio="none"
              role="img"
              aria-label={chartTitle}
            >
              {[0, 25, 50, 75, 100].map((mark) => {
                const y = Math.round(
                  svgChart.padY + (1 - mark / 100) * (svgChart.height - svgChart.padY * 2),
                );
                return (
                  <line
                    key={mark}
                    x1="20"
                    x2={svgChart.width - 20}
                    y1={y}
                    y2={y}
                    stroke="#edf1f7"
                    strokeWidth="1"
                    vectorEffect="non-scaling-stroke"
                  />
                );
              })}
              {svgChart.areaPath && (
                <path d={svgChart.areaPath} fill="var(--bluep)" opacity="0.7" />
              )}
              {svgChart.coords.length > 1 && (
                <polyline
                  fill="none"
                  stroke="var(--blue)"
                  strokeWidth="3"
                  vectorEffect="non-scaling-stroke"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={svgChart.polyline}
                />
              )}
            </svg>
            <div className="chart-points" aria-hidden="true">
              {svgChart.coords.map((c, idx) => (
                <span
                  key={`${c.label}-${idx}`}
                  className="chart-point"
                  style={{ left: `${c.leftPct}%`, top: `${c.topPct}%` }}
                  title={`${c.label}: ${c.value}%`}
                />
              ))}
            </div>
          </div>
          <div className="chart-labels">
            {svgChart.coords.map((c, idx) => (
              <span key={`${c.label}-${idx}`} title={`${c.label}: ${c.value}%`}>
                {c.label}
              </span>
            ))}
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <div>
              <h2>School updates</h2>
              <p>Latest announcements and upcoming dates</p>
            </div>
          </div>
          <div className="feed">
            {metrics.feed.length > 0 ? (
              metrics.feed.map((item) => (
                <div className="feed-item" key={item.id}>
                  <span className="feed-mark" aria-hidden="true">
                    {item.kind === 'Event' ? '◷' : '•'}
                  </span>
                  <div>
                    <b>{item.title}</b>
                    <p>{item.detail}</p>
                    <time>{item.time}</time>
                  </div>
                </div>
              ))
            ) : (
              <p className="muted-copy">No school updates recorded yet.</p>
            )}
          </div>
        </section>
      </div>

      {quickActions.length > 0 && (
        <section className="card">
          <div className="card-head quick-head">
            <div>
              <h2>Quick actions</h2>
              <p>Jump directly to your {role.toLowerCase()} modules</p>
            </div>
          </div>
          <div className="head-actions">
            {quickActions.map((act) => (
              <button
                key={act.target}
                type="button"
                className={`btn ${act.primary ? 'primary' : ''}`}
                onClick={() => go(act.target)}
              >
                {act.label}
              </button>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
