import { expect, test, type Page } from '@playwright/test';

const STORAGE_KEY = 'edupulse-react-demo-v1';

interface ErrorTracker {
  consoleErrors: string[];
  pageErrors: string[];
  httpErrors: string[];
}

function attachErrorTracker(page: Page): ErrorTracker {
  const tracker: ErrorTracker = {
    consoleErrors: [],
    pageErrors: [],
    httpErrors: [],
  };
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      tracker.consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    tracker.pageErrors.push(String(err));
  });
  page.on('response', (res) => {
    if (res.status() >= 400) {
      tracker.httpErrors.push(`${res.status()} ${res.url()}`);
    }
  });
  return tracker;
}

async function seedAndOpen(page: Page, hash = '#/portal', payload?: unknown): Promise<void> {
  await page.goto('/#/');
  await page.evaluate(
    ({ key, raw }) => {
      if (raw === undefined) {
        window.localStorage.removeItem(key);
      } else {
        window.localStorage.setItem(key, typeof raw === 'string' ? raw : JSON.stringify(raw));
      }
    },
    { key: STORAGE_KEY, raw: payload },
  );
  await page.goto(`/${hash}`);
  await page.reload();
  await page.waitForLoadState('networkidle');
}

async function clickNav(page: Page, label: string): Promise<void> {
  const btn = page.locator('.nav button').filter({ hasText: new RegExp(`^•?\\s*${label}$`) }).first();
  await btn.click();
}

async function checkNoNaNOrSvgNaN(page: Page): Promise<void> {
  const result = await page.evaluate(() => {
    const text = document.body.innerText || '';
    const nanMatches = text.match(/\bNaN\b|\bundefined\b/g);
    const badSvgs: string[] = [];
    document.querySelectorAll('svg, svg *').forEach((el) => {
      for (const attr of Array.from(el.attributes)) {
        if (/NaN|undefined/i.test(attr.value)) {
          badSvgs.push(`${el.tagName}[${attr.name}=${attr.value}]`);
        }
      }
    });
    return { nanMatches, badSvgs };
  });
  expect(result.nanMatches).toBeNull();
  expect(result.badSvgs).toEqual([]);
}

function buildLargeDataset() {
  const classes = ['Primary 4', 'Primary 5', 'Primary 6', 'JHS 1', 'JHS 2', 'JHS 3'];
  const subjects = ['Mathematics', 'English Language', 'Integrated Science', 'Social Studies', 'ICT', 'French', 'RME'];
  const terms = ['Term 1', 'Term 2', 'Term 3'];
  const channels = ['Mobile Money', 'Bank Transfer', 'Cash', 'Card'];
  const attStatuses = ['Present', 'Present', 'Present', 'Present', 'Late', 'Absent'];
  const feeStatuses = ['Paid', 'Part-paid', 'Overdue'];
  const payStatuses = ['Successful', 'Successful', 'Successful', 'Pending', 'Failed'];

  const students = Array.from({ length: 2000 }, (_, i) => ({
    id: `EP-2026-${String(i + 1).padStart(4, '0')}`,
    name: `Student ${i + 1} Mensah`,
    class: classes[i % classes.length],
    guardian: `Guardian ${i + 1}`,
    phone: `024 ${100 + (i % 899)} ${1000 + (i % 8999)}`,
    attendance: `${80 + (i % 21)}%`,
    status: i % 25 === 0 ? 'Inactive' : 'Active',
  }));
  const results = Array.from({ length: 2000 }, (_, i) => {
    const ca = 15 + (i % 26);
    const exam = 20 + ((i * 7) % 41);
    const total = ca + exam;
    const grade = total >= 80 ? 'A' : total >= 70 ? 'B' : total >= 60 ? 'C' : total >= 50 ? 'D' : 'E';
    return {
      id: `EP-2026-${String((i % 2000) + 1).padStart(4, '0')}`,
      name: `Student ${(i % 2000) + 1} Mensah`,
      class: classes[i % classes.length],
      subject: subjects[i % subjects.length],
      term: terms[i % terms.length],
      ca,
      exam,
      total,
      grade,
    };
  });
  const fees = Array.from({ length: 2000 }, (_, i) => {
    const amt = 1000 + (i % 5) * 150;
    const st = feeStatuses[i % feeStatuses.length];
    const paid = st === 'Paid' ? amt : st === 'Part-paid' ? Math.round(amt / 2) : 0;
    return {
      id: `INV-${String(i + 1).padStart(4, '0')}`,
      name: `Student ${(i % 2000) + 1} Mensah`,
      class: classes[i % classes.length],
      term: terms[i % terms.length],
      amount: `GHS ${amt.toLocaleString()}`,
      paid: `GHS ${paid.toLocaleString()}`,
      balance: `GHS ${(amt - paid).toLocaleString()}`,
      status: st,
    };
  });
  const payments = Array.from({ length: 1000 }, (_, i) => ({
    id: `TXN-${10000 + i}`,
    name: `Student ${(i % 2000) + 1} Mensah`,
    method: channels[i % channels.length],
    amount: `GHS ${300 + (i % 10) * 100}`,
    date: `${String(1 + (i % 28)).padStart(2, '0')} Nov 2026`,
    status: payStatuses[i % payStatuses.length],
  }));
  const attendance = Array.from({ length: 1000 }, (_, i) => ({
    id: `EP-2026-${String((i % 2000) + 1).padStart(4, '0')}`,
    name: `Student ${(i % 2000) + 1} Mensah`,
    class: classes[i % classes.length],
    date: `2026-11-${String(1 + (i % 28)).padStart(2, '0')}`,
    status: attStatuses[i % attStatuses.length],
  }));
  const teachers = Array.from({ length: 50 }, (_, i) => ({
    id: `T-${100 + i}`,
    name: `Teacher ${i + 1} Addo`,
    subject: subjects[i % subjects.length],
    class: classes[i % classes.length],
    phone: `020 555 ${1000 + i}`,
    status: 'Active',
  }));
  const announcements = Array.from({ length: 50 }, (_, i) => ({
    id: `AN-${i + 1}`,
    name: `School announcement #${i + 1} for Term 1`,
    date: '26 Nov 2026',
    audience: 'All guardians',
    status: 'Published',
  }));
  const calendar = Array.from({ length: 50 }, (_, i) => ({
    id: `EV-${i + 1}`,
    name: `Academic Event #${i + 1}`,
    date: `2026-12-${String(1 + (i % 28)).padStart(2, '0')}`,
    type: i % 2 === 0 ? 'Academic' : 'Examination',
    audience: 'Whole school',
  }));
  return { students, results, fees, payments, attendance, teachers, announcements, calendar };
}

test.describe('1. TanStack Router & RBAC Navigation', () => {
  test('routes cleanly across Landing, Login, Portal sections, unknown slugs, RBAC & Back/Forward unsaved guard', async ({
    page,
  }) => {
    const errors = attachErrorTracker(page);
    await seedAndOpen(page, '#/');

    // Landing
    await expect(page.locator('.lp-page')).toBeVisible();
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();

    // Login
    await expect(page.locator('.auth-page')).toBeVisible();
    expect(page.url()).toContain('#/login');
    await page.getByRole('button', { name: /Enter Headmaster portal/i }).click();

    // Portal Overview
    await expect(page.locator('h1')).toContainText('Good morning');
    expect(page.url()).toContain('#/portal');

    // Deep-link / navigation to Students, Reports, Settings
    await clickNav(page, 'Students');
    await expect(page.locator('h1')).toHaveText('Students');
    expect(page.url()).toContain('#/portal/students');

    await clickNav(page, 'Reports');
    await expect(page.locator('h1')).toHaveText('Reports & Analytics');
    expect(page.url()).toContain('#/portal/reports');

    await clickNav(page, 'Settings');
    await expect(page.locator('h1')).toHaveText('School Settings');
    expect(page.url()).toContain('#/portal/settings');

    // Unknown slug redirects cleanly to /portal Overview
    await page.goto('/#/portal/nonexistent');
    await expect(page.locator('h1')).toContainText('Good morning');

    // Unauthorized direct slug for Bursar -> Settings renders access-denied card cleanly
    await page.locator('.role-select').selectOption('Bursar');
    await page.evaluate(() => {
      window.location.hash = '#/portal/settings';
    });
    await expect(page.locator('.access-denied-card')).toBeVisible();
    await page.getByRole('button', { name: /Back to Overview/i }).click();
    await expect(page.locator('h1')).toContainText('Good morning');

    // Switching role directly from Reports (Headmaster -> Teacher) must clamp cleanly with 0 React hook errors
    await page.locator('.role-select').selectOption('Headmaster');
    await clickNav(page, 'Reports');
    await expect(page.locator('h1')).toHaveText('Reports & Analytics');
    await page.locator('.role-select').selectOption('Teacher');
    await expect(page.locator('h1')).toContainText('Good morning');
    expect(errors.consoleErrors).toEqual([]);
    expect(errors.pageErrors).toEqual([]);

    // Unauthorized direct slug for Teacher -> Reports renders access-denied card cleanly
    await page.evaluate(() => {
      window.location.hash = '#/portal/reports';
    });
    await expect(page.locator('.access-denied-card')).toBeVisible();
    await page.getByRole('button', { name: /Back to Overview/i }).click();

    // Browser Back/Forward & Unsaved Settings guard
    await page.locator('.role-select').selectOption('Headmaster');
    await clickNav(page, 'Students');
    await clickNav(page, 'Settings');
    await expect(page.locator('h1')).toHaveText('School Settings');

    // Edit School Motto to trigger dirty state
    const mottoInput = page.locator('label.field', { hasText: 'School Motto' }).locator('input');
    await mottoInput.fill('Unsaved Guard Motto');

    // Trigger browser Back -> ConfirmModal intercepts
    await page.goBack();
    await expect(page.locator('.confirm-modal')).toBeVisible();
    await expect(page.locator('.confirm-modal h2')).toHaveText('Discard unsaved settings?');
    await page.getByRole('button', { name: 'Stay on Settings' }).click();
    await expect(page.locator('h1')).toHaveText('School Settings');

    // Trigger sidebar click -> ConfirmModal intercepts -> Discard & leave succeeds
    await clickNav(page, 'Students');
    await expect(page.locator('.confirm-modal')).toBeVisible();
    await page.getByRole('button', { name: 'Discard & leave' }).click();
    await expect(page.locator('h1')).toHaveText('Students');

    expect(errors.consoleErrors).toEqual([]);
    expect(errors.pageErrors).toEqual([]);
    expect(errors.httpErrors).toEqual([]);
  });
});

test.describe('2. Reports Full Workflow', () => {
  test('Headmaster vs Bursar tabs, filters, Executive Collection Progress, sorting, pagination, CSV formula neutralization, Print modal & Snapshots', async ({
    page,
  }) => {
    const errors = attachErrorTracker(page);
    await seedAndOpen(page, '#/portal');

    // Headmaster sees 5 tabs
    await clickNav(page, 'Reports');
    await expect(page.locator('.tab-strip [role="tab"]')).toHaveText([
      'Executive Summary',
      'Academic',
      'Attendance',
      'Finance & Fees',
      'Payments',
    ]);

    // Executive Summary Collection Progress updates with statusFilter & search
    const ringCounts = page.locator('.ring-stat-row strong');
    await expect(ringCounts).toHaveText(['3', '2', '1']);
    await page.locator('select[aria-label="Filter by status"]').selectOption('High (>=80%)');
    await expect(ringCounts).toHaveText(['2', '1', '0']);
    await page.locator('select[aria-label="Filter by status"]').selectOption('All');
    await page.locator('input[aria-label="Search report records"]').fill('JHS 3');
    await expect(ringCounts).toHaveText(['1', '0', '0']);
    await page.getByRole('button', { name: 'Clear Filters' }).click();
    await expect(ringCounts).toHaveText(['3', '2', '1']);

    // Bursar sees ONLY Finance & Payments
    await page.locator('.role-select').selectOption('Bursar');
    await clickNav(page, 'Reports');
    await expect(page.locator('.tab-strip [role="tab"]')).toHaveText(['Finance & Fees', 'Payments']);
    await page.locator('.role-select').selectOption('Headmaster');
    await clickNav(page, 'Reports');

    // Inject 15 results including formula payload to verify sorting, pagination & CSV export
    await page.evaluate((key) => {
      const raw = JSON.parse(window.localStorage.getItem(key) || '{}');
      raw.results = Array.from({ length: 15 }, (_, i) => ({
        id: `EP-P-${i + 1}`,
        name: i === 0 ? `=CMD|' /C calc'!A0` : `Student ${i + 1}`,
        class: i % 2 === 0 ? 'JHS 2' : 'Primary 6',
        subject: i % 3 === 0 ? 'Mathematics' : 'English Language',
        term: 'Term 1',
        ca: 20 + (i % 15),
        exam: 30 + (i % 25),
        total: 50 + (i % 15) + (i % 25),
        grade: 'B',
      }));
      window.localStorage.setItem(key, JSON.stringify(raw));
    }, STORAGE_KEY);
    await page.reload();
    await clickNav(page, 'Reports');
    await page.getByRole('tab', { name: 'Academic' }).click();

    // Sorting asc / desc on Total column
    const totalSortBtn = page.locator('.sort-btn', { hasText: 'Total' });
    await totalSortBtn.click();
    await expect(page.locator('th[aria-sort="ascending"]')).toContainText('Total');
    const ascVals = await page
      .locator('.data-table tbody tr td:nth-child(7)')
      .allTextContents();
    const ascNums = ascVals.map(Number);
    expect(ascNums.every((v, i, arr) => i === 0 || arr[i - 1] <= v)).toBe(true);

    await totalSortBtn.click();
    await expect(page.locator('th[aria-sort="descending"]')).toContainText('Total');

    // Pagination (10 rows/page -> 2 pages)
    await page.locator('select[aria-label="Rows per page"]').selectOption('10');
    await expect(page.locator('.data-table tbody tr')).toHaveCount(10);
    await page.locator('button[aria-label="Next page"]').click();
    await expect(page.locator('.data-table tbody tr')).toHaveCount(5);
    await expect(page.locator('.pagination-page')).toHaveText('Page 2 of 2');

    // CSV export download & formula neutralization
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export CSV' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^edupulse-report-academic-\d{4}-\d{2}-\d{2}\.csv$/);
    const stream = await download.createReadStream();
    expect(stream).not.toBeNull();
    let csvText = '';
    if (stream) {
      for await (const chunk of stream) {
        csvText += String(chunk);
      }
    }
    expect(csvText).toContain(`"'=CMD|' /C calc'!A0"`);

    // Print / Preview modal (Escape close + backdrop close + scroll unlock)
    await page.getByRole('button', { name: 'Print / Preview' }).click();
    await expect(page.locator('.print-modal')).toBeVisible();
    await expect(page.locator('.print-kpi')).toHaveCount(4);
    await expect(page.locator('.print-table-wrap tbody tr')).toHaveCount(15);
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('hidden');
    await page.keyboard.press('Escape');
    await expect(page.locator('.print-modal')).toHaveCount(0);
    expect(await page.evaluate(() => document.body.style.overflow)).not.toBe('hidden');

    await page.getByRole('button', { name: 'Print / Preview' }).click();
    await page.locator('.print-modal-backdrop').dispatchEvent('mousedown');
    await expect(page.locator('.print-modal')).toHaveCount(0);
    expect(await page.evaluate(() => document.body.style.overflow)).not.toBe('hidden');

    // Snapshot Save, Restore Filters, Preview & Delete
    await page.getByRole('tab', { name: 'Finance & Fees' }).click();
    await page.locator('select[aria-label="Filter by class"]').selectOption('Primary 6');
    await page.locator('select[aria-label="Filter by status"]').selectOption('Overdue');
    await page.getByRole('button', { name: 'Save Snapshot' }).click();
    await expect(page.locator('.snapshot-item')).toHaveCount(1);

    await page.getByRole('tab', { name: 'Executive Summary' }).click();
    await page.getByRole('button', { name: 'Clear Filters' }).click();
    await page.locator('.snapshot-item').getByRole('button', { name: 'Restore Filters' }).click();
    await expect(page.getByRole('tab', { name: 'Finance & Fees' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('select[aria-label="Filter by class"]')).toHaveValue('Primary 6');
    await expect(page.locator('select[aria-label="Filter by status"]')).toHaveValue('Overdue');

    await page.locator('.snapshot-item').getByRole('button', { name: 'Preview' }).click();
    await expect(page.locator('.print-modal .modal-head h2')).toContainText('Saved Snapshot Preview');
    await page.keyboard.press('Escape');
    await page.locator('.snapshot-item').getByRole('button', { name: 'Delete' }).click();
    await expect(page.locator('.snapshot-item')).toHaveCount(0);

    expect(errors.consoleErrors).toEqual([]);
    expect(errors.pageErrors).toEqual([]);
    expect(errors.httpErrors).toEqual([]);
  });
});

test.describe('3. Settings Full Workflow', () => {
  test('validation, canonical channel toggle, live Save + result re-grading + Audit diffs & confirmed RESET', async ({
    page,
  }) => {
    const errors = attachErrorTracker(page);
    await seedAndOpen(page, '#/portal/settings');

    // Canonical payment channel toggle: off -> dirty, back on -> clean!
    await page.getByRole('tab', { name: 'Finance & Billing' }).click();
    const cardCheckbox = page.locator('.check-chip', { hasText: 'Card' }).locator('input');
    await cardCheckbox.click();
    await expect(page.locator('.settings-savebar')).toHaveClass(/is-dirty/);
    await cardCheckbox.click();
    await expect(page.locator('.settings-savebar')).not.toHaveClass(/is-dirty/);
    await expect(page.getByRole('button', { name: 'Save settings' })).toBeDisabled();

    // Validation across tabs: Profile (empty schoolName, bad email, low-contrast #ffffff)
    await page.getByRole('tab', { name: 'School Profile' }).click();
    await page.locator('label.field', { hasText: 'School Name' }).locator('input').fill('');
    await page.locator('label.field', { hasText: 'Contact Email' }).locator('input').fill('invalid-email');
    await page.locator('input[type="color"]').fill('#ffffff');
    await expect(page.locator('.field-error', { hasText: /contrast/i })).toBeVisible();

    // Academic: CA+Exam != 100, non-descending thresholds, termEndDate < termStartDate
    await page.getByRole('tab', { name: 'Academic & Grading' }).click();
    await page.locator('label.field', { hasText: 'Continuous Assessment' }).locator('input').fill('50');
    await page.locator('label.threshold-box', { hasText: 'Grade A' }).locator('input').fill('60');
    await page.locator('label.threshold-box', { hasText: 'Grade B' }).locator('input').fill('80');
    await page.locator('label.field', { hasText: 'Term End Date' }).locator('input').fill('2026-08-01');

    // Finance: bad invoice prefix + uncheck all channels
    await page.getByRole('tab', { name: 'Finance & Billing' }).click();
    await page.locator('label.field', { hasText: 'Invoice Prefix' }).locator('input').fill('a!');
    const channelBoxes = page.locator('.channel-checks input[type="checkbox"]');
    const boxCount = await channelBoxes.count();
    for (let i = 0; i < boxCount; i += 1) {
      if (await channelBoxes.nth(i).isChecked()) {
        await channelBoxes.nth(i).click();
      }
    }

    // Verify error badges and Save blocked
    await expect(page.locator('.tab-error-badge')).toHaveCount(3);
    await page.getByRole('button', { name: 'Save settings' }).click();
    await expect(page.locator('.toast')).toContainText(/validation/i);
    await expect(page.locator('.settings-savebar')).toHaveClass(/is-dirty/);

    // Discard invalid edits, then perform valid Save
    await page.getByRole('button', { name: 'Discard' }).click();
    await page.getByRole('tab', { name: 'School Profile' }).click();
    await page.locator('label.field', { hasText: 'School Name' }).locator('input').fill('Accra Ridge International');
    await page.locator('label.field', { hasText: 'Headmaster Name' }).locator('input').fill('Prof. Kwabena Mensah');
    await page.locator('button[aria-label="Select Accra Teal"]').click();

    await page.getByRole('tab', { name: 'Academic & Grading' }).click();
    await page.locator('label.field', { hasText: 'Current Term' }).locator('select').selectOption('Term 2');
    await page.locator('label.threshold-box', { hasText: 'Grade A' }).locator('input').fill('75');

    await page.getByRole('tab', { name: 'Notifications & Controls' }).click();
    await page.locator('label.field', { hasText: 'Portal Announcement Banner' }).locator('textarea').fill('Mid-term exams Monday');
    await page.locator('.toggle-row', { hasText: 'Compact Workspace Mode' }).locator('input').click();

    await page.getByRole('button', { name: 'Save settings' }).click();
    await expect(page.locator('.toast')).toContainText('recalculated');

    // Verify live propagation across Shell, Audit Trail, Dashboard, Results & Reports
    await expect(page.locator('.sidebar .school b')).toHaveText('Accra Ridge International');
    await expect(page.locator('.portal-banner')).toContainText('Mid-term exams Monday');
    await expect(page.locator('.shell')).toHaveClass(/compact/);

    await page.getByRole('tab', { name: 'Data & Audit' }).click();
    await expect(page.locator('.audit-item').first()).toContainText('Adom Academy');
    await expect(page.locator('.audit-item').first()).toContainText('Accra Ridge International');

    await clickNav(page, 'Overview');
    await expect(page.locator('h1')).toContainText('Prof. Kwabena Mensah');

    await clickNav(page, 'Results');
    const abenaRow = page.locator('.data-table tbody tr', { hasText: 'Abena Owusu' });
    await expect(abenaRow.locator('td').nth(7)).toHaveText('A');

    await clickNav(page, 'Reports');
    await expect(page.locator('.page-head .eyebrow')).toContainText('Accra Ridge International');
    await expect(page.locator('.page-head .eyebrow')).toContainText('Term 2');

    // Confirmed Demo Reset (requires exact uppercase RESET)
    await clickNav(page, 'Settings');
    await page.getByRole('tab', { name: 'Data & Audit' }).click();
    await page.getByRole('button', { name: 'Reset Demo Data...' }).click();
    const confirmResetBtn = page.locator('.confirm-modal').getByRole('button', { name: 'Reset Demo Data' });
    await expect(confirmResetBtn).toBeDisabled();
    await page.locator('.confirm-modal input').fill('reset');
    await expect(confirmResetBtn).toBeDisabled();
    await page.locator('.confirm-modal input').fill('RESET');
    await expect(confirmResetBtn).toBeEnabled();
    await confirmResetBtn.click();
    await expect(page.locator('.sidebar .school b')).toHaveText('Adom Academy');

    expect(errors.consoleErrors).toEqual([]);
    expect(errors.pageErrors).toEqual([]);
    expect(errors.httpErrors).toEqual([]);
  });
});

test.describe('4. Chaos Resilience', () => {
  test('corrupted localStorage records & nested snapshots/audit self-heal with 0 NaN & 0 negative currency', async ({
    page,
  }) => {
    const errors = attachErrorTracker(page);
    await seedAndOpen(page, '#/portal', {
      students: [null, 'bad', { id: 'S1', name: 'Test', class: 'JHS 1', attendance: 'NaN%', status: 'Active' }],
      fees: [
        { id: 'F1', name: 'Bad Fee', class: 'JHS 1', term: 'Term 1', amount: 'GHS NaN', paid: 'GHS -999', balance: 'garbage', status: 'Overdue' },
        { id: 'F2', name: 'Neg Fee', class: 'JHS 2', term: 'Term 1', amount: -500, paid: -200, balance: -300, status: 'Part-paid' },
      ],
      results: [{ id: 'R1', name: 'Bad Result', class: 'JHS 1', subject: 'Math', ca: 'NaN', exam: 'abc', total: 'NaN', grade: '' }],
      payments: [{ id: 'P1', name: 'Bad Pay', method: 'Cash', amount: 'GHS NaN', date: '2026', status: 'Successful' }],
      reportSnapshots: [null, { id: 'SNAP-BAD', title: 123, tab: 'finance', filters: { search: 123 }, kpis: [null, {}] }],
      settingsAudit: [null, { id: 'AUD-BAD', changes: [null] }],
    });

    for (const nav of ['Overview', 'Fees', 'Results', 'Payments', 'Reports', 'Settings']) {
      await clickNav(page, nav);
      await checkNoNaNOrSvgNaN(page);
      const bodyTxt = await page.evaluate(() => document.body.innerText);
      expect(bodyTxt).not.toMatch(/(?:^|\s)-\s*GHS|GHS\s*-|-\s*999|\bgarbage\b/i);
    }

    expect(errors.consoleErrors).toEqual([]);
    expect(errors.pageErrors).toEqual([]);
  });

  test('zero-data state renders cleanly with zero NaN in DOM/SVG', async ({ page }) => {
    const errors = attachErrorTracker(page);
    await seedAndOpen(page, '#/portal', {
      students: [],
      teachers: [],
      attendance: [],
      results: [],
      fees: [],
      payments: [],
      announcements: [],
      calendar: [],
      reportSnapshots: [],
      settingsAudit: [],
    });

    for (const role of ['Headmaster', 'Bursar', 'Teacher', 'Student', 'Parent / Guardian']) {
      await page.locator('.role-select').selectOption(role);
      await checkNoNaNOrSvgNaN(page);
    }
    await page.locator('.role-select').selectOption('Headmaster');
    await clickNav(page, 'Reports');
    for (const tab of ['Executive Summary', 'Academic', 'Attendance', 'Finance & Fees', 'Payments']) {
      await page.getByRole('tab', { name: tab }).click();
      await checkNoNaNOrSvgNaN(page);
    }
    expect(errors.consoleErrors).toEqual([]);
    expect(errors.pageErrors).toEqual([]);
  });

  test('repeated QuotaExceededError triggers warning toast every time without uncaught errors', async ({
    page,
  }) => {
    const errors = attachErrorTracker(page);
    await seedAndOpen(page, '#/portal/reports');

    await page.evaluate(() => {
      Storage.prototype.setItem = function () {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      };
    });

    // 1st failed write: Snapshot
    await page.getByRole('button', { name: 'Save Snapshot' }).click();
    await expect(page.locator('.toast')).toContainText(/quota/i);

    // 2nd failed write: Settings Save
    await clickNav(page, 'Settings');
    await page.locator('label.field', { hasText: 'School Motto' }).locator('input').fill('Quota test 2');
    await page.getByRole('button', { name: 'Save settings' }).click();
    await expect(page.locator('.toast')).toContainText(/quota/i);

    expect(errors.consoleErrors).toEqual([]);
    expect(errors.pageErrors).toEqual([]);
  });

  test('hostile XSS & 200-char unbroken strings execute 0 XSS and cause 0px horizontal overflow', async ({
    page,
  }) => {
    const errors = attachErrorTracker(page);
    const long200 = 'SuperLongUnbrokenSchoolAndStudentName'.repeat(6).slice(0, 200);
    const xss = `<img src=x onerror="window.__xss=1">`;
    await seedAndOpen(page, '#/portal', {
      students: [{ id: 'H-1', name: xss, class: 'JHS 2', guardian: long200, phone: '024', attendance: '95%', status: 'Active' }],
      fees: [{ id: 'INV-H1', name: long200, class: 'JHS 2', term: 'Term 1', amount: 'GHS 1,250', paid: 'GHS 500', balance: 'GHS 750', status: 'Part-paid' }],
      announcements: [{ id: 'AN-H1', name: `${xss} ${long200}`, date: '26 Nov 2026', audience: 'All', status: 'Published' }],
      settings: { profile: { schoolName: long200, location: xss, headmasterName: xss } },
    });

    for (const vp of [
      { width: 1440, height: 900 },
      { width: 375, height: 812 },
    ]) {
      await page.setViewportSize(vp);
      for (const nav of ['Overview', 'Students', 'Fees', 'Reports', 'Settings']) {
        await page.evaluate((lbl) => {
          const btn = Array.from(document.querySelectorAll('.nav button')).find(
            (b) => b.textContent?.replace('•', '').trim() === lbl,
          );
          if (btn instanceof HTMLButtonElement) btn.click();
        }, nav);
        await page.waitForTimeout(80);
        const check = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          xss: (window as unknown as { __xss?: unknown }).__xss,
        }));
        expect(check.xss).toBeUndefined();
        expect(check.scrollWidth).toBeLessThanOrEqual(check.innerWidth);
      }
    }

    expect(errors.consoleErrors).toEqual([]);
    expect(errors.pageErrors).toEqual([]);
  });

  test('75+ rapid random Chaos Monkey interactions leave 0 errors, 0 stuck modals & unlocked scroll', async ({
    page,
  }) => {
    const errors = attachErrorTracker(page);
    await seedAndOpen(page, '#/portal');
    const roles = ['Headmaster', 'Teacher', 'Student', 'Parent / Guardian', 'Bursar'];

    for (let i = 0; i < 76; i += 1) {
      const mod = i % 8;
      if (mod === 0) {
        await page.evaluate(() => {
          const btns = Array.from(document.querySelectorAll('.nav button'));
          const pick = btns[Math.floor(Math.random() * btns.length)];
          if (pick instanceof HTMLButtonElement) pick.click();
        });
      } else if (mod === 1) {
        await page.locator('.role-select').selectOption(roles[i % roles.length]);
      } else if (mod === 2) {
        await page.locator('.role-select').selectOption('Headmaster');
        await clickNav(page, 'Reports');
      } else if (mod === 3) {
        await page.evaluate(() => {
          const tabs = Array.from(document.querySelectorAll('.tab-strip [role="tab"]'));
          const pick = tabs[Math.floor(Math.random() * tabs.length)];
          if (pick instanceof HTMLButtonElement) pick.click();
        });
      } else if (mod === 4) {
        await page.evaluate(() => {
          const sorts = Array.from(document.querySelectorAll('.sort-btn'));
          const pick = sorts[Math.floor(Math.random() * sorts.length)];
          if (pick instanceof HTMLButtonElement) pick.click();
        });
      } else if (mod === 5) {
        await page.evaluate(() => {
          const btn = Array.from(document.querySelectorAll('button')).find((b) =>
            b.textContent?.includes('Save Snapshot'),
          );
          if (btn instanceof HTMLButtonElement) {
            btn.click();
            btn.click();
          }
        });
      } else if (mod === 6) {
        await page.evaluate(() => {
          const btn = Array.from(document.querySelectorAll('button')).find(
            (b) => b.textContent?.includes('Print / Preview') || b.textContent?.includes('+ Add record'),
          );
          if (btn instanceof HTMLButtonElement) btn.click();
        });
      } else {
        await page.keyboard.press('Escape');
      }
    }

    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(page.locator('.modal')).toHaveCount(0);
    expect(await page.evaluate(() => document.body.style.overflow)).not.toBe('hidden');
    expect(errors.consoleErrors).toEqual([]);
    expect(errors.pageErrors).toEqual([]);
  });
});

test.describe('5. High-Traffic Scale Load Test (8,150 Records)', () => {
  test('renders 8,150 records cleanly with bounded DOM rows and fast 2,000-result re-grading', async ({
    page,
  }) => {
    const errors = attachErrorTracker(page);
    await seedAndOpen(page, '#/portal', buildLargeDataset());

    // Dashboard
    await expect(page.locator('.kpi .kpi-value').first()).toHaveText('2,000');

    // Records (Students & Fees) bounded DOM rows <= 100
    await clickNav(page, 'Students');
    expect(await page.locator('.data-table tbody tr').count()).toBeLessThanOrEqual(100);
    await page.locator('input[type="search"]').fill('Student 199');
    expect(await page.locator('.data-table tbody tr').count()).toBeGreaterThan(0);

    await clickNav(page, 'Fees');
    expect(await page.locator('.data-table tbody tr').count()).toBeLessThanOrEqual(100);

    // Reports all 5 tabs bounded <= 100 + Print Preview <= 200 with truncation notice
    await clickNav(page, 'Reports');
    for (const tab of ['Executive Summary', 'Academic', 'Attendance', 'Finance & Fees', 'Payments']) {
      await page.getByRole('tab', { name: tab }).click();
      expect(await page.locator('.data-table tbody tr').count()).toBeLessThanOrEqual(100);
    }

    await page.getByRole('tab', { name: 'Academic' }).click();
    await page.getByRole('button', { name: 'Print / Preview' }).click();
    await expect(page.locator('.print-table-wrap tbody tr')).toHaveCount(200);
    await expect(page.locator('.print-cap-notice')).toContainText('Showing first 200 of 2,000');
    await page.keyboard.press('Escape');

    // Settings: re-grade 2,000 results cleanly
    await clickNav(page, 'Settings');
    await page.getByRole('tab', { name: 'Academic & Grading' }).click();
    await page.locator('label.threshold-box', { hasText: 'Grade A' }).locator('input').fill('78');
    await page.getByRole('button', { name: 'Save settings' }).click();
    await expect(page.locator('.toast')).toContainText('recalculated');

    expect(errors.consoleErrors).toEqual([]);
    expect(errors.pageErrors).toEqual([]);
    expect(errors.httpErrors).toEqual([]);
  });
});

test.describe('6. 5-Viewport Responsive & Alignment Sweep', () => {
  test('zero horizontal overflow, 31x31 logo, 768px stacked header, circular 320px chart dots & 0 HTTP 404s', async ({
    page,
  }) => {
    const errors = attachErrorTracker(page);
    await seedAndOpen(page, '#/portal');

    const viewports = [
      { width: 320, height: 640 },
      { width: 375, height: 812 },
      { width: 768, height: 1024 },
      { width: 1024, height: 768 },
      { width: 1440, height: 900 },
    ];

    for (const vp of viewports) {
      await page.setViewportSize(vp);

      const assertClean = async () => {
        const metrics = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }));
        expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);
        await checkNoNaNOrSvgNaN(page);
      };

      await page.goto('/#/');
      await assertClean();

      await page.goto('/#/login');
      await assertClean();

      await page.goto('/#/portal');
      await assertClean();

      // Check circular 10x10 chart dots at 320px
      if (vp.width === 320) {
        const dotDiffs = await page.evaluate(() =>
          Array.from(document.querySelectorAll('.chart-point')).map((el) => {
            const r = el.getBoundingClientRect();
            return { w: r.width, h: r.height, diff: Math.abs(r.width - r.height) };
          }),
        );
        expect(dotDiffs.length).toBeGreaterThan(0);
        for (const d of dotDiffs) {
          expect(d.diff).toBeLessThanOrEqual(1);
        }
      }

      // Check 31x31 .school-logo + untruncated school name at 320, 768, 1440
      if (vp.width === 320 || vp.width === 768 || vp.width === 1440) {
        if (vp.width === 320) {
          await page.locator('.mobile-menu').click();
          await expect(page.locator('.sidebar.open')).toBeVisible();
          await assertClean();
        }
        const logoCheck = await page.evaluate(() => {
          const logo = document.querySelector('.school-logo');
          const bEl = document.querySelector('.school b');
          const lr = logo?.getBoundingClientRect();
          return {
            w: lr ? Math.round(lr.width) : 0,
            h: lr ? Math.round(lr.height) : 0,
            truncated: bEl ? bEl.scrollWidth > bEl.clientWidth : true,
          };
        });
        expect(logoCheck.w).toBeLessThanOrEqual(32);
        expect(logoCheck.h).toBeLessThanOrEqual(32);
        expect(Math.abs(logoCheck.w - logoCheck.h)).toBeLessThanOrEqual(1);
        expect(logoCheck.truncated).toBe(false);
        if (vp.width === 320) {
          await page.keyboard.press('Escape');
        }
      }

      // Records, Reports (all 5 tabs + Print Modal), Settings (all 5 tabs + Reset Modal)
      await page.goto('/#/portal/students');
      await assertClean();

      await page.goto('/#/portal/reports');
      await assertClean();

      // Check 768px Reports stacked .page-head & single-row .head-actions
      if (vp.width === 768) {
        const head768 = await page.evaluate(() => {
          const ph = document.querySelector('.page-head');
          const btns = Array.from(document.querySelectorAll('.page-head .head-actions button'));
          const ys = btns.map((b) => Math.round(b.getBoundingClientRect().y));
          return {
            flexDir: ph ? getComputedStyle(ph).flexDirection : '',
            sameRow: ys.length === 3 && Math.max(...ys) - Math.min(...ys) <= 2,
          };
        });
        expect(head768.flexDir).toBe('column');
        expect(head768.sameRow).toBe(true);
      }

      for (const tab of ['Academic', 'Attendance', 'Finance & Fees', 'Payments']) {
        await page.getByRole('tab', { name: tab }).click();
        await assertClean();
      }
      await page.getByRole('button', { name: 'Print / Preview' }).click();
      await assertClean();
      await page.keyboard.press('Escape');

      await page.goto('/#/portal/settings');
      for (const tab of [
        'School Profile',
        'Academic & Grading',
        'Finance & Billing',
        'Notifications & Controls',
        'Data & Audit',
      ]) {
        await page.getByRole('tab', { name: tab }).click();
        await assertClean();
      }
      await page.getByRole('button', { name: 'Reset Demo Data...' }).click();
      await assertClean();
      await page.keyboard.press('Escape');
    }

    expect(errors.consoleErrors).toEqual([]);
    expect(errors.pageErrors).toEqual([]);
    expect(errors.httpErrors).toEqual([]);
  });
});
