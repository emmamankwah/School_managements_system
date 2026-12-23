import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createAssignment,
  createClassroom,
  createSubject,
  createTimetableSlot,
  deleteAssignment,
  deleteClassroom,
  deleteSubject,
  deleteTimetableSlot,
  fetchAssignments,
  fetchAssignmentSubmissions,
  fetchClassrooms,
  fetchReportCards,
  fetchSubjects,
  fetchTimetable,
  gradeStudentSubmission,
  promoteStudents,
  resolveMediaUrl,
  submitBulkAttendance,
  submitBulkResults,
  submitStudentAssignment,
  updateAssignment,
  uploadMediaFile,
  type AssignmentRecord,
  type AssignmentSubmissionRecord,
  type AuthUserSummary,
  type ClassroomRecord,
  type DayOfWeek,
  type SubjectRecord,
  type TerminalReportCard,
  type TimetableSlotRecord,
} from '../apiClient';
import { DEFAULT_SETTINGS } from '../data';
import { computeGrade, formatShortDateTime } from '../utils';
import { Badge, ConfirmModal, EmptyState } from './UiPrimitives';
import type { EduPulseDb, Role, SchoolSettings, ToastTone } from '../types';

type AcademicsTab = 'timetable' | 'classroom' | 'report-cards' | 'assignments' | 'promotion';
type AttendanceChoice = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';

const DAYS: readonly DayOfWeek[] = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'];
const DAY_LABELS: Record<DayOfWeek, string> = {
  MONDAY: 'Monday',
  TUESDAY: 'Tuesday',
  WEDNESDAY: 'Wednesday',
  THURSDAY: 'Thursday',
  FRIDAY: 'Friday',
};

export interface AcademicsPageProps {
  role: Role;
  authUser: AuthUserSummary | null;
  db: EduPulseDb;
  settings?: SchoolSettings;
  showToast: (message: string, tone?: ToastTone) => void;
  onRefreshDb: () => Promise<void>;
  onBackToOverview: () => void;
}

export default function AcademicsPage({
  role,
  authUser,
  db,
  settings,
  showToast,
  onRefreshDb,
  onBackToOverview,
}: AcademicsPageProps) {
  const effectiveSettings = settings || DEFAULT_SETTINGS;
  const isHeadmaster = role === 'Headmaster';
  const isStaff = role === 'Headmaster' || role === 'Teacher';
  const isStudent = role === 'Student';

  const [tab, setTab] = useState<AcademicsTab>('timetable');
  const [loading, setLoading] = useState(false);

  // Live API collections
  const [classrooms, setClassrooms] = useState<ClassroomRecord[]>([]);
  const [subjects, setSubjects] = useState<SubjectRecord[]>([]);
  const [timetable, setTimetable] = useState<TimetableSlotRecord[]>([]);
  const [reportCards, setReportCards] = useState<TerminalReportCard[]>([]);
  const [assignments, setAssignments] = useState<AssignmentRecord[]>([]);

  // Shared class list derived from classrooms + students
  const allClassNames = useMemo(() => {
    const set = new Set<string>();
    for (const c of classrooms) set.add(c.name);
    for (const s of db.students || []) {
      if (s.class) set.add(s.class);
    }
    if (set.size === 0) {
      ['Primary 6', 'JHS 1', 'JHS 2', 'JHS 3'].forEach((c) => set.add(c));
    }
    return Array.from(set).sort();
  }, [classrooms, db.students]);

  const allSubjectNames = useMemo(() => {
    const set = new Set<string>();
    for (const s of subjects) set.add(s.name);
    for (const r of db.results || []) {
      if (r.subject) set.add(r.subject);
    }
    if (set.size === 0) {
      ['Mathematics', 'English Language', 'Integrated Science', 'Social Studies'].forEach((s) =>
        set.add(s),
      );
    }
    return Array.from(set).sort();
  }, [subjects, db.results]);

  // Tab 1: Timetable, Classes & Subjects state
  const [selectedTimetableClass, setSelectedTimetableClass] = useState('JHS 2');
  const [newClassName, setNewClassName] = useState('');
  const [newClassLevel, setNewClassLevel] = useState('JHS');
  const [newClassRoom, setNewClassRoom] = useState('');
  const [newClassTeacher, setNewClassTeacher] = useState('');
  const [newClassCapacity, setNewClassCapacity] = useState('40');

  const [newSubCode, setNewSubCode] = useState('');
  const [newSubName, setNewSubName] = useState('');
  const [newSubDept, setNewSubDept] = useState('STEM');

  const [slotDay, setSlotDay] = useState<DayOfWeek>('MONDAY');
  const [slotStart, setSlotStart] = useState('10:30');
  const [slotEnd, setSlotEnd] = useState('11:30');
  const [slotSubject, setSlotSubject] = useState('Mathematics');
  const [slotTeacher, setSlotTeacher] = useState('');
  const [slotRoom, setSlotRoom] = useState('');

  // Tab 2: Bulk Roll-Call & Gradebook state
  const [classroomMode, setClassroomMode] = useState<'rollcall' | 'gradebook'>('rollcall');
  const [bulkClass, setBulkClass] = useState('JHS 2');
  const [rollDate, setRollDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [rollStatuses, setRollStatuses] = useState<Record<string, AttendanceChoice>>({});
  const [bulkSubject, setBulkSubject] = useState('Mathematics');
  const [bulkTerm, setBulkTerm] = useState(effectiveSettings.academic.currentTerm || 'Term 1');
  const [gradeInputs, setGradeInputs] = useState<Record<string, { ca: string; exam: string }>>({});
  const [savingBulk, setSavingBulk] = useState(false);

  // Tab 3: Report Cards state
  const [reportTerm, setReportTerm] = useState(effectiveSettings.academic.currentTerm || 'Term 1');
  const [selectedCardStudentId, setSelectedCardStudentId] = useState('');

  // Tab 4: Assignments state
  const [asgTitle, setAsgTitle] = useState('');
  const [asgSubject, setAsgSubject] = useState('Mathematics');
  const [asgClass, setAsgClass] = useState('JHS 2');
  const [asgDueDate, setAsgDueDate] = useState(() => {
    const d = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 10);
  });
  const [asgMaxScore, setAsgMaxScore] = useState('20');
  const [asgDesc, setAsgDesc] = useState('');
  const [asgAttachmentUrl, setAsgAttachmentUrl] = useState('');
  const [uploadingAsgFile, setUploadingAsgFile] = useState(false);
  const [uploadingSubFile, setUploadingSubFile] = useState(false);
  const [activeAssignmentId, setActiveAssignmentId] = useState<string | null>(null);
  const [submissions, setSubmissions] = useState<AssignmentSubmissionRecord[]>([]);
  const [loadingSubs, setLoadingSubs] = useState(false);
  const [studentAnswer, setStudentAnswer] = useState('');
  const [studentLink, setStudentLink] = useState('');
  const [gradeDrafts, setGradeDrafts] = useState<Record<string, { score: string; feedback: string }>>(
    {},
  );

  // Tab 5: Promotion state
  const [promoAction, setPromoAction] = useState<'PROMOTE' | 'GRADUATE'>('PROMOTE');
  const [promoFromClass, setPromoFromClass] = useState('JHS 1');
  const [promoToClass, setPromoToClass] = useState('JHS 2');
  const [promoConfirmOpen, setPromoConfirmOpen] = useState(false);
  const [promoting, setPromoting] = useState(false);

  const loadAcademicsData = useCallback(async () => {
    if (!authUser) return;
    setLoading(true);
    try {
      const [clsRes, subRes, ttRes, asgRes] = await Promise.all([
        fetchClassrooms(),
        fetchSubjects(),
        fetchTimetable(),
        fetchAssignments(),
      ]);
      setClassrooms(clsRes.data);
      setSubjects(subRes.data);
      setTimetable(ttRes.data);
      setAssignments(asgRes.data);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load academics data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [authUser, showToast]);

  const loadReportCards = useCallback(async () => {
    if (!authUser) return;
    try {
      const res = await fetchReportCards({ term: reportTerm });
      setReportCards(res.data);
      if (res.data.length > 0) {
        setSelectedCardStudentId((prev) =>
          res.data.some((c) => c.student.id === prev) ? prev : res.data[0].student.id,
        );
      } else {
        setSelectedCardStudentId('');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load report cards.', 'error');
    }
  }, [authUser, reportTerm, showToast]);

  useEffect(() => {
    void loadAcademicsData();
  }, [loadAcademicsData]);

  useEffect(() => {
    if (tab === 'report-cards') {
      void loadReportCards();
    }
  }, [tab, loadReportCards]);

  // Keep roll-call and gradebook rows synced when class / subject / db changes
  const classStudents = useMemo(
    () =>
      (db.students || []).filter(
        (s) => s.class === bulkClass && /^active$/i.test(String(s.status || 'Active')),
      ),
    [db.students, bulkClass],
  );

  useEffect(() => {
    const nextRoll: Record<string, AttendanceChoice> = {};
    for (const s of classStudents) {
      const existing = (db.attendance || []).find(
        (a) => a.id === s.id && a.date === rollDate,
      );
      const st = String(existing?.status || 'Present').toUpperCase();
      nextRoll[s.id] = (
        ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'].includes(st) ? st : 'PRESENT'
      ) as AttendanceChoice;
    }
    setRollStatuses(nextRoll);
  }, [classStudents, db.attendance, rollDate]);

  useEffect(() => {
    const nextGrades: Record<string, { ca: string; exam: string }> = {};
    for (const s of classStudents) {
      const existing = (db.results || []).find(
        (r) =>
          r.id === s.id &&
          r.subject.toLowerCase() === bulkSubject.toLowerCase() &&
          (r.term || bulkTerm) === bulkTerm,
      );
      nextGrades[s.id] = {
        ca: existing ? String(existing.ca) : '30',
        exam: existing ? String(existing.exam) : '45',
      };
    }
    setGradeInputs(nextGrades);
  }, [classStudents, db.results, bulkSubject, bulkTerm]);

  const promoCandidates = useMemo(
    () =>
      (db.students || []).filter(
        (s) => s.class === promoFromClass && /^active$/i.test(String(s.status || 'Active')),
      ),
    [db.students, promoFromClass],
  );

  const visibleTimetableSlots = useMemo(
    () => timetable.filter((s) => !selectedTimetableClass || s.className === selectedTimetableClass),
    [timetable, selectedTimetableClass],
  );

  const activeReportCard = useMemo(
    () => reportCards.find((c) => c.student.id === selectedCardStudentId) || reportCards[0] || null,
    [reportCards, selectedCardStudentId],
  );

  // Handlers: Classes, Subjects, Timetable
  const handleAddClassroom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser) return;
    try {
      await createClassroom({
        name: newClassName.trim(),
        level: newClassLevel.trim(),
        room: newClassRoom.trim(),
        capacity: Number(newClassCapacity) || 40,
        classTeacherName: newClassTeacher.trim(),
      });
      setNewClassName('');
      setNewClassRoom('');
      setNewClassTeacher('');
      showToast('Classroom created.', 'success');
      await loadAcademicsData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to create classroom.', 'error');
    }
  };

  const handleDeleteClassroom = async (id: string) => {
    try {
      await deleteClassroom(id);
      showToast('Classroom removed.', 'default');
      await loadAcademicsData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete classroom.', 'error');
    }
  };

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser) return;
    try {
      await createSubject({
        code: newSubCode.trim().toUpperCase(),
        name: newSubName.trim(),
        department: newSubDept.trim(),
        isCore: true,
      });
      setNewSubCode('');
      setNewSubName('');
      showToast('Subject added to catalog.', 'success');
      await loadAcademicsData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to add subject.', 'error');
    }
  };

  const handleDeleteSubject = async (id: string) => {
    try {
      await deleteSubject(id);
      showToast('Subject removed.', 'default');
      await loadAcademicsData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to remove subject.', 'error');
    }
  };

  const handleAddTimetableSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser) return;
    try {
      await createTimetableSlot({
        className: selectedTimetableClass,
        dayOfWeek: slotDay,
        startTime: slotStart,
        endTime: slotEnd,
        subjectName: slotSubject,
        teacherName: slotTeacher.trim(),
        room: slotRoom.trim(),
      });
      setSlotTeacher('');
      setSlotRoom('');
      showToast('Timetable period added.', 'success');
      await loadAcademicsData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to add timetable slot.', 'error');
    }
  };

  const handleDeleteSlot = async (id: string) => {
    try {
      await deleteTimetableSlot(id);
      showToast('Period removed from timetable.', 'default');
      await loadAcademicsData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete period.', 'error');
    }
  };

  // Handlers: Bulk Attendance & Gradebook
  const handleMarkAllPresent = () => {
    const next: Record<string, AttendanceChoice> = {};
    for (const s of classStudents) next[s.id] = 'PRESENT';
    setRollStatuses(next);
  };

  const handleSaveBulkAttendance = async () => {
    if (!authUser || classStudents.length === 0) return;
    setSavingBulk(true);
    try {
      const res = await submitBulkAttendance({
        className: bulkClass,
        date: rollDate,
        term: bulkTerm,
        entries: classStudents.map((s) => ({
          studentId: s.id,
          status: rollStatuses[s.id] || 'PRESENT',
        })),
      });
      await onRefreshDb();
      showToast(`Saved attendance roll-call for ${res.savedCount} student(s).`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save roll-call.', 'error');
    } finally {
      setSavingBulk(false);
    }
  };

  const handleSaveBulkResults = async () => {
    if (!authUser || classStudents.length === 0) return;
    setSavingBulk(true);
    try {
      const res = await submitBulkResults({
        className: bulkClass,
        subject: bulkSubject,
        term: bulkTerm,
        entries: classStudents.map((s) => ({
          studentId: s.id,
          caScore: Number(gradeInputs[s.id]?.ca ?? 0) || 0,
          examScore: Number(gradeInputs[s.id]?.exam ?? 0) || 0,
        })),
      });
      await onRefreshDb();
      showToast(`Saved ${bulkSubject} scores for ${res.savedCount} student(s).`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save class scores.', 'error');
    } finally {
      setSavingBulk(false);
    }
  };

  // Handlers: Assignments & Submissions
  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser) return;
    try {
      await createAssignment({
        title: asgTitle.trim(),
        subject: asgSubject,
        className: asgClass,
        term: effectiveSettings.academic.currentTerm,
        description: asgDesc.trim(),
        dueDate: new Date(`${asgDueDate}T17:00:00.000Z`).toISOString(),
        maxScore: Number(asgMaxScore) || 20,
        attachmentUrl: asgAttachmentUrl.trim() || undefined,
        status: 'OPEN',
      });
      setAsgTitle('');
      setAsgDesc('');
      setAsgAttachmentUrl('');
      showToast('Assignment published.', 'success');
      await loadAcademicsData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to create assignment.', 'error');
    }
  };

  const handleOpenSubmissions = async (assignmentId: string) => {
    setActiveAssignmentId(assignmentId);
    setLoadingSubs(true);
    try {
      const res = await fetchAssignmentSubmissions(assignmentId);
      setSubmissions(res.data);
      const drafts: Record<string, { score: string; feedback: string }> = {};
      for (const s of res.data) {
        drafts[s.studentId] = {
          score: s.score !== null && s.score !== undefined ? String(s.score) : '',
          feedback: s.feedback || '',
        };
      }
      setGradeDrafts(drafts);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load submissions.', 'error');
    } finally {
      setLoadingSubs(false);
    }
  };

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAssignmentId) return;
    try {
      await submitStudentAssignment(activeAssignmentId, {
        content: studentAnswer.trim(),
        attachmentUrl: studentLink.trim() || undefined,
      });
      setStudentAnswer('');
      setStudentLink('');
      showToast('Homework submitted successfully.', 'success');
      await loadAcademicsData();
      await handleOpenSubmissions(activeAssignmentId);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to submit assignment.', 'error');
    }
  };

  const handleGradeSubmission = async (assignmentId: string, studentId: string) => {
    const draft = gradeDrafts[studentId];
    if (!draft || draft.score === '') {
      showToast('Enter a numeric score before saving.', 'warning');
      return;
    }
    try {
      await gradeStudentSubmission(assignmentId, {
        studentId,
        score: Number(draft.score),
        feedback: draft.feedback,
      });
      showToast('Submission graded.', 'success');
      await handleOpenSubmissions(assignmentId);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to grade submission.', 'error');
    }
  };

  const handleToggleAssignmentStatus = async (asg: AssignmentRecord) => {
    try {
      const nextStatus = asg.status === 'OPEN' ? 'CLOSED' : 'OPEN';
      await updateAssignment(asg.id, { status: nextStatus });
      showToast(`Assignment marked ${nextStatus}.`, 'default');
      await loadAcademicsData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update assignment.', 'error');
    }
  };

  const handleDeleteAssignment = async (id: string) => {
    try {
      await deleteAssignment(id);
      if (activeAssignmentId === id) setActiveAssignmentId(null);
      showToast('Assignment deleted.', 'default');
      await loadAcademicsData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete assignment.', 'error');
    }
  };

  // Handler: Bulk Promotion
  const handleConfirmPromotion = async () => {
    if (!authUser) return;
    setPromoting(true);
    try {
      const res = await promoteStudents({
        fromClass: promoFromClass,
        action: promoAction,
        ...(promoAction === 'PROMOTE' ? { toClass: promoToClass } : {}),
      });
      setPromoConfirmOpen(false);
      await onRefreshDb();
      await loadAcademicsData();
      showToast(res.summary, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to process promotion.', 'error');
    } finally {
      setPromoting(false);
    }
  };

  const activeAssignment = assignments.find((a) => a.id === activeAssignmentId) || null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22 }}>Academics & Classroom Workflows</h1>
          <p className="muted" style={{ margin: '4px 0 0', fontSize: 13 }}>
            Timetables, class roll-call, bulk gradebook, printable terminal report cards, homework assignments, and promotions.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {authUser && (
            <button type="button" className="btn" onClick={() => void loadAcademicsData()} disabled={loading}>
              {loading ? 'Syncing…' : 'Sync Live Data'}
            </button>
          )}
          <button type="button" className="btn" onClick={onBackToOverview}>
            ← Overview
          </button>
        </div>
      </div>

      {!authUser && (
        <div className="badge amber no-print" style={{ padding: '10px 14px' }}>
          You are viewing in offline demo mode. Sign in to the live backend API to use Timetable, Bulk Roll-Call, Report Cards, Assignments, and Promotion persistence.
        </div>
      )}

      <nav className="acad-tabs no-print" role="tablist" aria-label="Academics sections">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'timetable'}
          className={`acad-tab-btn ${tab === 'timetable' ? 'active' : ''}`}
          onClick={() => setTab('timetable')}
        >
          Classes & Timetable
        </button>
        {isStaff && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'classroom'}
            className={`acad-tab-btn ${tab === 'classroom' ? 'active' : ''}`}
            onClick={() => setTab('classroom')}
          >
            Roll-Call & Gradebook
          </button>
        )}
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'report-cards'}
          className={`acad-tab-btn ${tab === 'report-cards' ? 'active' : ''}`}
          onClick={() => setTab('report-cards')}
        >
          Terminal Report Cards
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'assignments'}
          className={`acad-tab-btn ${tab === 'assignments' ? 'active' : ''}`}
          onClick={() => setTab('assignments')}
        >
          Assignments ({assignments.length})
        </button>
        {isHeadmaster && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'promotion'}
            className={`acad-tab-btn ${tab === 'promotion' ? 'active' : ''}`}
            onClick={() => setTab('promotion')}
          >
            Promotion / Rollover
          </button>
        )}
      </nav>

      {/* ==================== TAB 1: CLASSES & TIMETABLE ==================== */}
      {tab === 'timetable' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <section className="card" style={{ padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 16 }}>Weekly Class Timetable</h2>
                <small className="muted">Monday – Friday scheduled lessons</small>
              </div>
              <select
                className="input"
                aria-label="Filter timetable by class"
                value={selectedTimetableClass}
                onChange={(e) => setSelectedTimetableClass(e.target.value)}
                style={{ width: 180 }}
              >
                {allClassNames.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="acad-timetable">
              {DAYS.map((day) => {
                const slots = visibleTimetableSlots.filter((s) => s.dayOfWeek === day);
                return (
                  <div key={day} className="acad-day-col">
                    <h4>{DAY_LABELS[day]}</h4>
                    {slots.length === 0 ? (
                      <span className="muted" style={{ fontSize: 12 }}>
                        No lessons scheduled
                      </span>
                    ) : (
                      slots.map((slot) => (
                        <div key={slot.id} className="acad-slot-card">
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                            <strong>{slot.subjectName}</strong>
                            {isStaff && authUser && (
                              <button
                                type="button"
                                className="auth-inline-link"
                                style={{ color: '#b91c1c' }}
                                onClick={() => void handleDeleteSlot(slot.id)}
                                aria-label={`Remove ${slot.subjectName}`}
                              >
                                ×
                              </button>
                            )}
                          </div>
                          <span style={{ color: '#2563eb', fontWeight: 600 }}>
                            {slot.startTime} – {slot.endTime}
                          </span>
                          {slot.teacherName && <span className="muted">{slot.teacherName}</span>}
                          {slot.room && <span className="muted">{slot.room}</span>}
                        </div>
                      ))
                    )}
                  </div>
                );
              })}
            </div>

            {isStaff && authUser && (
              <form
                onSubmit={(e) => void handleAddTimetableSlot(e)}
                style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16, paddingTop: 14, borderTop: '1px solid #e2e8f0' }}
              >
                <select className="input" value={slotDay} onChange={(e) => setSlotDay(e.target.value as DayOfWeek)}>
                  {DAYS.map((d) => (
                    <option key={d} value={d}>
                      {DAY_LABELS[d]}
                    </option>
                  ))}
                </select>
                <input className="input" type="time" value={slotStart} onChange={(e) => setSlotStart(e.target.value)} required />
                <input className="input" type="time" value={slotEnd} onChange={(e) => setSlotEnd(e.target.value)} required />
                <select className="input" value={slotSubject} onChange={(e) => setSlotSubject(e.target.value)}>
                  {allSubjectNames.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
                <input
                  className="input"
                  placeholder="Teacher name"
                  value={slotTeacher}
                  onChange={(e) => setSlotTeacher(e.target.value)}
                />
                <input
                  className="input"
                  placeholder="Room (e.g. Rm 2)"
                  value={slotRoom}
                  onChange={(e) => setSlotRoom(e.target.value)}
                />
                <button type="submit" className="btn primary">
                  + Add Period
                </button>
              </form>
            )}
          </section>

          <div className="acad-grid-2">
            {/* Classrooms Directory */}
            <section className="card" style={{ padding: 20 }}>
              <h2 style={{ margin: '0 0 12px', fontSize: 16 }}>Classrooms ({classrooms.length})</h2>
              {classrooms.length === 0 ? (
                <EmptyState title="No classrooms configured" description="Headmasters can add classrooms below." />
              ) : (
                <table className="table">
                  <thead>
                    <tr>
                      <th>Class</th>
                      <th>Room / Teacher</th>
                      <th>Enrolled</th>
                      {isHeadmaster && <th />}
                    </tr>
                  </thead>
                  <tbody>
                    {classrooms.map((c) => (
                      <tr key={c.id}>
                        <td>
                          <strong>{c.name}</strong>
                          <div className="muted" style={{ fontSize: 12 }}>
                            {c.level}
                          </div>
                        </td>
                        <td>
                          <div>{c.classTeacherName || 'Unassigned'}</div>
                          <div className="muted" style={{ fontSize: 12 }}>
                            {c.room || '—'}
                          </div>
                        </td>
                        <td>
                          {c.studentCount} / {c.capacity}
                        </td>
                        {isHeadmaster && (
                          <td style={{ textAlign: 'right' }}>
                            <button
                              type="button"
                              className="btn danger"
                              onClick={() => void handleDeleteClassroom(c.id)}
                            >
                              Delete
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {isHeadmaster && authUser && (
                <form onSubmit={(e) => void handleAddClassroom(e)} style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8, marginTop: 14 }}>
                  <input className="input" required placeholder="Class name (e.g. JHS 2B)" value={newClassName} onChange={(e) => setNewClassName(e.target.value)} />
                  <input className="input" placeholder="Level (Primary / JHS)" value={newClassLevel} onChange={(e) => setNewClassLevel(e.target.value)} />
                  <input className="input" placeholder="Room" value={newClassRoom} onChange={(e) => setNewClassRoom(e.target.value)} />
                  <input className="input" placeholder="Class Teacher" value={newClassTeacher} onChange={(e) => setNewClassTeacher(e.target.value)} />
                  <input className="input" type="number" min={1} max={200} placeholder="Capacity" value={newClassCapacity} onChange={(e) => setNewClassCapacity(e.target.value)} />
                  <button type="submit" className="btn primary">
                    + Add Class
                  </button>
                </form>
              )}
            </section>

            {/* Subject Catalog */}
            <section className="card" style={{ padding: 20 }}>
              <h2 style={{ margin: '0 0 12px', fontSize: 16 }}>Subject Catalog ({subjects.length})</h2>
              {subjects.length === 0 ? (
                <EmptyState title="No subjects yet" description="Add Ghanaian GES subjects below." />
              ) : (
                <table className="table">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Subject</th>
                      <th>Department</th>
                      {isHeadmaster && <th />}
                    </tr>
                  </thead>
                  <tbody>
                    {subjects.map((sub) => (
                      <tr key={sub.id}>
                        <td>
                          <code>{sub.code}</code>
                        </td>
                        <td>
                          <strong>{sub.name}</strong>
                        </td>
                        <td className="muted">{sub.department}</td>
                        {isHeadmaster && (
                          <td style={{ textAlign: 'right' }}>
                            <button
                              type="button"
                              className="btn danger"
                              onClick={() => void handleDeleteSubject(sub.id)}
                            >
                              Delete
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {isHeadmaster && authUser && (
                <form onSubmit={(e) => void handleAddSubject(e)} style={{ display: 'grid', gridTemplateColumns: '1fr 2fr 1.5fr auto', gap: 8, marginTop: 14 }}>
                  <input className="input" required placeholder="Code (FRN)" value={newSubCode} onChange={(e) => setNewSubCode(e.target.value)} />
                  <input className="input" required placeholder="Subject name" value={newSubName} onChange={(e) => setNewSubName(e.target.value)} />
                  <input className="input" placeholder="Department" value={newSubDept} onChange={(e) => setNewSubDept(e.target.value)} />
                  <button type="submit" className="btn primary">
                    + Add
                  </button>
                </form>
              )}
            </section>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: BULK ROLL-CALL & GRADEBOOK ==================== */}
      {tab === 'classroom' && isStaff && (
        <section className="card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div className="auth-mode-tabs" style={{ width: 'auto', minWidth: 320 }}>
              <button
                type="button"
                className={`auth-mode-btn ${classroomMode === 'rollcall' ? 'active' : ''}`}
                onClick={() => setClassroomMode('rollcall')}
              >
                Daily Attendance Roll-Call
              </button>
              <button
                type="button"
                className={`auth-mode-btn ${classroomMode === 'gradebook' ? 'active' : ''}`}
                onClick={() => setClassroomMode('gradebook')}
              >
                Bulk Class Gradebook
              </button>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <select className="input" value={bulkClass} onChange={(e) => setBulkClass(e.target.value)}>
                {allClassNames.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              {classroomMode === 'rollcall' ? (
                <>
                  <input className="input" type="date" value={rollDate} onChange={(e) => setRollDate(e.target.value)} />
                  <button type="button" className="btn" onClick={handleMarkAllPresent}>
                    Mark All Present
                  </button>
                </>
              ) : (
                <>
                  <select className="input" value={bulkSubject} onChange={(e) => setBulkSubject(e.target.value)}>
                    {allSubjectNames.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <select className="input" value={bulkTerm} onChange={(e) => setBulkTerm(e.target.value)}>
                    {(effectiveSettings.academic.terms || ['Term 1', 'Term 2', 'Term 3']).map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </>
              )}
            </div>
          </div>

          {classStudents.length === 0 ? (
            <EmptyState
              title={`No active students in ${bulkClass}`}
              description="Enroll students in this class or choose another class above."
            />
          ) : classroomMode === 'rollcall' ? (
            <>
              <table className="table">
                <thead>
                  <tr>
                    <th>Student ID</th>
                    <th>Student Name</th>
                    <th>Attendance Status ({rollDate})</th>
                  </tr>
                </thead>
                <tbody>
                  {classStudents.map((stu) => {
                    const current = rollStatuses[stu.id] || 'PRESENT';
                    return (
                      <tr key={stu.id}>
                        <td>
                          <code>{stu.id}</code>
                        </td>
                        <td>
                          <strong>{stu.name}</strong>
                        </td>
                        <td>
                          <div className="acad-pill-group">
                            {(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'] as const).map((status) => (
                              <button
                                key={status}
                                type="button"
                                className={`acad-pill ${
                                  current === status ? `active-${status.toLowerCase()}` : ''
                                }`}
                                onClick={() =>
                                  setRollStatuses((prev) => ({ ...prev, [stu.id]: status }))
                                }
                              >
                                {status[0] + status.slice(1).toLowerCase()}
                              </button>
                            ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn primary"
                  disabled={!authUser || savingBulk}
                  onClick={() => void handleSaveBulkAttendance()}
                >
                  {savingBulk
                    ? 'Saving Roll-Call…'
                    : `Save Roll-Call (${classStudents.length} students)`}
                </button>
              </div>
            </>
          ) : (
            <>
              <table className="table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>CA (/{effectiveSettings.academic.caWeight})</th>
                    <th>Exam (/{effectiveSettings.academic.examWeight})</th>
                    <th>Total</th>
                    <th>Projected Grade</th>
                  </tr>
                </thead>
                <tbody>
                  {classStudents.map((stu) => {
                    const ca = Number(gradeInputs[stu.id]?.ca ?? 0) || 0;
                    const exam = Number(gradeInputs[stu.id]?.exam ?? 0) || 0;
                    const clampedCa = Math.min(effectiveSettings.academic.caWeight, Math.max(0, ca));
                    const clampedExam = Math.min(
                      effectiveSettings.academic.examWeight,
                      Math.max(0, exam),
                    );
                    const total = Math.round((clampedCa + clampedExam) * 10) / 10;
                    const grade = computeGrade(total, effectiveSettings.academic.thresholds);
                    return (
                      <tr key={stu.id}>
                        <td>
                          <strong>{stu.name}</strong>
                          <div className="muted" style={{ fontSize: 12 }}>
                            {stu.id}
                          </div>
                        </td>
                        <td>
                          <input
                            type="number"
                            min={0}
                            max={effectiveSettings.academic.caWeight}
                            step="0.5"
                            className="acad-score-input"
                            value={gradeInputs[stu.id]?.ca ?? ''}
                            onChange={(e) =>
                              setGradeInputs((prev) => ({
                                ...prev,
                                [stu.id]: { ca: e.target.value, exam: prev[stu.id]?.exam ?? '0' },
                              }))
                            }
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            min={0}
                            max={effectiveSettings.academic.examWeight}
                            step="0.5"
                            className="acad-score-input"
                            value={gradeInputs[stu.id]?.exam ?? ''}
                            onChange={(e) =>
                              setGradeInputs((prev) => ({
                                ...prev,
                                [stu.id]: { ca: prev[stu.id]?.ca ?? '0', exam: e.target.value },
                              }))
                            }
                          />
                        </td>
                        <td>
                          <strong>{total}</strong>
                        </td>
                        <td>
                          <Badge value={grade} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn primary"
                  disabled={!authUser || savingBulk}
                  onClick={() => void handleSaveBulkResults()}
                >
                  {savingBulk
                    ? 'Saving Scores…'
                    : `Save ${bulkSubject} Scores (${classStudents.length} students)`}
                </button>
              </div>
            </>
          )}
        </section>
      )}

      {/* ==================== TAB 3: TERMINAL REPORT CARDS ==================== */}
      {tab === 'report-cards' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card no-print" style={{ padding: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <select className="input" value={reportTerm} onChange={(e) => setReportTerm(e.target.value)}>
                {(effectiveSettings.academic.terms || ['Term 1', 'Term 2', 'Term 3']).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <select
                className="input"
                aria-label="Select student report card"
                value={selectedCardStudentId}
                onChange={(e) => setSelectedCardStudentId(e.target.value)}
                style={{ minWidth: 240 }}
              >
                {reportCards.map((c) => (
                  <option key={c.student.id} value={c.student.id}>
                    {c.student.fullName} ({c.student.className} · {c.student.studentCode})
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              className="btn primary"
              disabled={!activeReportCard}
              onClick={() => window.print()}
            >
              Print / Save PDF
            </button>
          </div>

          {!activeReportCard ? (
            <EmptyState
              title="No report card available"
              description="Sign in and ensure student results exist for the selected term."
            />
          ) : (
            <article className="report-card-sheet">
              <header className="report-card-head">
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  {resolveMediaUrl(activeReportCard.school.logoUrl) && (
                    <img
                      src={resolveMediaUrl(activeReportCard.school.logoUrl)!}
                      alt=""
                      className="media-logo-preview"
                    />
                  )}
                  <div>
                    <span className="lp-eyebrow">Official Terminal Report Card</span>
                    <h2>{activeReportCard.school.schoolName}</h2>
                    <div className="muted" style={{ fontSize: 13 }}>
                      {activeReportCard.school.location}
                      {activeReportCard.school.motto ? ` · "${activeReportCard.school.motto}"` : ''}
                    </div>
                  </div>
                </div>
                <div style={{ textAlign: 'right', fontSize: 13 }}>
                  <strong>{activeReportCard.term}</strong>
                  <div className="muted">Academic Year {activeReportCard.school.academicYear}</div>
                  <div className="muted">{activeReportCard.school.contactPhone}</div>
                </div>
              </header>

              <section className="report-card-meta">
                <div>
                  <small>Student Name</small>
                  <strong>{activeReportCard.student.fullName}</strong>
                </div>
                <div>
                  <small>Student ID</small>
                  <strong>{activeReportCard.student.studentCode}</strong>
                </div>
                <div>
                  <small>Class / Form</small>
                  <strong>{activeReportCard.student.className}</strong>
                </div>
                <div>
                  <small>Guardian</small>
                  <span>{activeReportCard.student.guardianName}</span>
                </div>
                <div>
                  <small>Guardian Phone</small>
                  <span>{activeReportCard.student.guardianPhone}</span>
                </div>
                <div>
                  <small>Class Teacher</small>
                  <span>{activeReportCard.student.classTeacherName}</span>
                </div>
              </section>

              <section className="report-card-kpis">
                <div className="report-card-kpi">
                  <small>Overall Average</small>
                  <strong>{activeReportCard.summary.averageScore}%</strong>
                </div>
                <div className="report-card-kpi">
                  <small>Overall Grade</small>
                  <strong>
                    {activeReportCard.summary.overallGrade} ({activeReportCard.summary.overallRemark})
                  </strong>
                </div>
                <div className="report-card-kpi">
                  <small>Class Position</small>
                  <strong>{activeReportCard.summary.positionLabel}</strong>
                </div>
                <div className="report-card-kpi">
                  <small>Attendance</small>
                  <strong>{activeReportCard.attendance.ratePercent}%</strong>
                  <span className="muted" style={{ fontSize: 11 }}>
                    {activeReportCard.attendance.present}P / {activeReportCard.attendance.absent}A /{' '}
                    {activeReportCard.attendance.late}L
                  </span>
                </div>
              </section>

              <table className="table">
                <thead>
                  <tr>
                    <th>Subject</th>
                    <th>CA ({activeReportCard.school.caWeight}%)</th>
                    <th>Exam ({activeReportCard.school.examWeight}%)</th>
                    <th>Total (100%)</th>
                    <th>Grade</th>
                    <th>Remark</th>
                  </tr>
                </thead>
                <tbody>
                  {activeReportCard.subjects.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="muted" style={{ textAlign: 'center', padding: 18 }}>
                        No subject scores recorded for {activeReportCard.term} yet.
                      </td>
                    </tr>
                  ) : (
                    activeReportCard.subjects.map((row) => (
                      <tr key={row.id}>
                        <td>
                          <strong>{row.subject}</strong>
                        </td>
                        <td>{row.caScore}</td>
                        <td>{row.examScore}</td>
                        <td>
                          <strong>{row.totalScore}</strong>
                        </td>
                        <td>
                          <Badge value={row.grade} />
                        </td>
                        <td>{row.remark}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>

              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: 14, fontSize: 13 }}>
                <strong>Headmaster&apos;s Remark:</strong> {activeReportCard.summary.headmasterRemark}
              </div>

              <div className="muted" style={{ fontSize: 11 }}>
                Grading Scale: A ≥ {activeReportCard.school.thresholds.gradeAThreshold} · B ≥{' '}
                {activeReportCard.school.thresholds.gradeBThreshold} · C ≥{' '}
                {activeReportCard.school.thresholds.gradeCThreshold} · D ≥{' '}
                {activeReportCard.school.thresholds.gradeDThreshold} · E &lt;{' '}
                {activeReportCard.school.thresholds.gradeDThreshold}
              </div>

              <footer className="report-card-signatures">
                <div className="report-card-sig">
                  <strong>{activeReportCard.student.classTeacherName}</strong>
                  <div>Class Teacher&apos;s Signature & Date</div>
                </div>
                <div className="report-card-sig">
                  <strong>{activeReportCard.school.headmasterName}</strong>
                  <div>Headmaster&apos;s Signature & School Stamp</div>
                </div>
              </footer>
            </article>
          )}
        </div>
      )}

      {/* ==================== TAB 4: ASSIGNMENTS & HOMEWORK ==================== */}
      {tab === 'assignments' && (
        <div className="acad-grid-2">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {isStaff && authUser && (
              <section className="card" style={{ padding: 20 }}>
                <h2 style={{ margin: '0 0 12px', fontSize: 16 }}>Post New Assignment</h2>
                <form onSubmit={(e) => void handleCreateAssignment(e)} style={{ display: 'grid', gap: 10 }}>
                  <input className="input" required placeholder="Assignment title" value={asgTitle} onChange={(e) => setAsgTitle(e.target.value)} />
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 90px', gap: 8 }}>
                    <select className="input" value={asgClass} onChange={(e) => setAsgClass(e.target.value)}>
                      {allClassNames.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <select className="input" value={asgSubject} onChange={(e) => setAsgSubject(e.target.value)}>
                      {allSubjectNames.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    <input className="input" type="date" value={asgDueDate} onChange={(e) => setAsgDueDate(e.target.value)} required />
                    <input className="input" type="number" min={1} max={1000} value={asgMaxScore} onChange={(e) => setAsgMaxScore(e.target.value)} title="Max score" />
                  </div>
                  <textarea
                    className="input"
                    rows={3}
                    placeholder="Instructions, chapters, or rubric…"
                    value={asgDesc}
                    onChange={(e) => setAsgDesc(e.target.value)}
                    style={{ height: 'auto', padding: 10 }}
                  />
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <label className="btn" style={{ cursor: uploadingAsgFile ? 'wait' : 'pointer' }}>
                      {uploadingAsgFile ? 'Uploading…' : 'Attach File (PDF/DOCX/Image)'}
                      <input
                        type="file"
                        accept=".pdf,.docx,image/png,image/jpeg,image/webp"
                        disabled={uploadingAsgFile}
                        style={{ display: 'none' }}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          setUploadingAsgFile(true);
                          try {
                            const uploaded = await uploadMediaFile({
                              file,
                              category: 'ASSIGNMENT_FILE',
                            });
                            setAsgAttachmentUrl(uploaded.url);
                            showToast(`Attached ${uploaded.originalName}`, 'success');
                          } catch (err) {
                            showToast(err instanceof Error ? err.message : 'File upload failed.', 'error');
                          } finally {
                            setUploadingAsgFile(false);
                          }
                        }}
                      />
                    </label>
                    {asgAttachmentUrl && (
                      <span className="muted" style={{ fontSize: 12 }}>
                        Attached ✓
                      </span>
                    )}
                  </div>
                  <button type="submit" className="btn primary">
                    Publish Assignment
                  </button>
                </form>
              </section>
            )}

            <section className="card" style={{ padding: 20 }}>
              <h2 style={{ margin: '0 0 12px', fontSize: 16 }}>Assignments ({assignments.length})</h2>
              {assignments.length === 0 ? (
                <EmptyState title="No assignments yet" description="Published assignments for your classes will appear here." />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {assignments.map((asg) => {
                    const mySub = asg.submissions?.[0];
                    return (
                      <div
                        key={asg.id}
                        style={{
                          padding: 14,
                          borderRadius: 10,
                          border: activeAssignmentId === asg.id ? '1.5px solid var(--brand, #3177df)' : '1px solid #e2e8f0',
                          background: '#fff',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <strong>{asg.title}</strong>
                          <Badge
                            value={asg.status}
                            tone={asg.status === 'OPEN' ? 'green' : asg.status === 'CLOSED' ? 'red' : 'amber'}
                          />
                        </div>
                        <div className="muted" style={{ fontSize: 12 }}>
                          {asg.className} · {asg.subject} · Due {formatShortDateTime(asg.dueDate)} · Max {asg.maxScore} pts
                        </div>
                        {asg.description && <p style={{ margin: '4px 0', fontSize: 13 }}>{asg.description}</p>}
                        {resolveMediaUrl(asg.attachmentUrl) && (
                          <a
                            href={resolveMediaUrl(asg.attachmentUrl)!}
                            target="_blank"
                            rel="noreferrer"
                            style={{ fontSize: 12, fontWeight: 600 }}
                          >
                            View attached worksheet / file ↗
                          </a>
                        )}
                        {mySub && (
                          <div style={{ fontSize: 12, color: '#166534', background: '#f0fdf4', padding: '6px 10px', borderRadius: 6 }}>
                            Status: <strong>{mySub.status}</strong>
                            {mySub.score !== null ? ` · Score: ${mySub.score}/${asg.maxScore}` : ''}
                            {mySub.feedback ? ` · Feedback: "${mySub.feedback}"` : ''}
                          </div>
                        )}
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                          <button
                            type="button"
                            className="btn"
                            onClick={() => void handleOpenSubmissions(asg.id)}
                          >
                            {isStudent
                              ? mySub
                                ? 'View / Update Submission'
                                : 'Submit Homework'
                              : `Submissions (${asg._count?.submissions ?? 0})`}
                          </button>
                          {isStaff && authUser && (
                            <>
                              <button
                                type="button"
                                className="btn"
                                onClick={() => void handleToggleAssignmentStatus(asg)}
                              >
                                {asg.status === 'OPEN' ? 'Close' : 'Reopen'}
                              </button>
                              <button
                                type="button"
                                className="btn danger"
                                onClick={() => void handleDeleteAssignment(asg.id)}
                              >
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          <section className="card" style={{ padding: 20 }}>
            <h2 style={{ margin: '0 0 12px', fontSize: 16 }}>
              {activeAssignment ? `Submissions · ${activeAssignment.title}` : 'Submission Details'}
            </h2>
            {!activeAssignment ? (
              <EmptyState
                title="Select an assignment"
                description="Choose an assignment on the left to submit homework or grade student responses."
              />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {isStudent && activeAssignment.status === 'OPEN' && (
                  <form onSubmit={(e) => void handleStudentSubmit(e)} style={{ display: 'grid', gap: 10, paddingBottom: 14, borderBottom: '1px solid #e2e8f0' }}>
                    <textarea
                      className="input"
                      required
                      rows={4}
                      placeholder="Type your homework answer or summary here…"
                      value={studentAnswer}
                      onChange={(e) => setStudentAnswer(e.target.value)}
                      style={{ height: 'auto', padding: 10 }}
                    />
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <input
                        className="input"
                        style={{ flex: 1, minWidth: 200 }}
                        placeholder="Optional link or uploaded file URL"
                        value={studentLink}
                        onChange={(e) => setStudentLink(e.target.value)}
                      />
                      <label className="btn" style={{ cursor: uploadingSubFile ? 'wait' : 'pointer' }}>
                        {uploadingSubFile ? 'Uploading…' : 'Upload File'}
                        <input
                          type="file"
                          accept=".pdf,.docx,image/png,image/jpeg,image/webp"
                          disabled={uploadingSubFile}
                          style={{ display: 'none' }}
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (!file) return;
                            setUploadingSubFile(true);
                            try {
                              const uploaded = await uploadMediaFile({
                                file,
                                category: 'SUBMISSION_FILE',
                              });
                              setStudentLink(uploaded.url);
                              showToast(`Uploaded ${uploaded.originalName}`, 'success');
                            } catch (err) {
                              showToast(err instanceof Error ? err.message : 'Upload failed.', 'error');
                            } finally {
                              setUploadingSubFile(false);
                            }
                          }}
                        />
                      </label>
                    </div>
                    <button type="submit" className="btn primary">
                      Submit Homework
                    </button>
                  </form>
                )}

                {loadingSubs ? (
                  <p className="muted">Loading submissions…</p>
                ) : submissions.length === 0 ? (
                  <EmptyState
                    title="No submissions yet"
                    description="Student responses will appear here once submitted."
                  />
                ) : (
                  submissions.map((sub) => (
                    <div
                      key={sub.id}
                      style={{
                        padding: 12,
                        borderRadius: 8,
                        border: '1px solid #e2e8f0',
                        background: '#f8fafc',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong>
                          {sub.student?.fullName || sub.studentId}{' '}
                          <span className="muted" style={{ fontWeight: 400, fontSize: 12 }}>
                            ({sub.student?.studentCode})
                          </span>
                        </strong>
                        <Badge
                          value={sub.status}
                          tone={sub.status === 'GRADED' ? 'green' : sub.status === 'LATE' ? 'amber' : 'blue'}
                        />
                      </div>
                      <p style={{ margin: 0, fontSize: 13 }}>{sub.content}</p>
                      {resolveMediaUrl(sub.attachmentUrl) && (
                        <a href={resolveMediaUrl(sub.attachmentUrl)!} target="_blank" rel="noreferrer" style={{ fontSize: 12 }}>
                          Attachment link ↗
                        </a>
                      )}
                      {isStaff && authUser ? (
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 6, flexWrap: 'wrap' }}>
                          <input
                            type="number"
                            min={0}
                            max={activeAssignment.maxScore}
                            className="acad-score-input"
                            placeholder={`/${activeAssignment.maxScore}`}
                            value={gradeDrafts[sub.studentId]?.score ?? ''}
                            onChange={(e) =>
                              setGradeDrafts((prev) => ({
                                ...prev,
                                [sub.studentId]: {
                                  score: e.target.value,
                                  feedback: prev[sub.studentId]?.feedback ?? '',
                                },
                              }))
                            }
                          />
                          <input
                            className="input"
                            style={{ flex: 1, minWidth: 160 }}
                            placeholder="Teacher feedback…"
                            value={gradeDrafts[sub.studentId]?.feedback ?? ''}
                            onChange={(e) =>
                              setGradeDrafts((prev) => ({
                                ...prev,
                                [sub.studentId]: {
                                  score: prev[sub.studentId]?.score ?? '',
                                  feedback: e.target.value,
                                },
                              }))
                            }
                          />
                          <button
                            type="button"
                            className="btn primary"
                            onClick={() => void handleGradeSubmission(activeAssignment.id, sub.studentId)}
                          >
                            Save Grade
                          </button>
                        </div>
                      ) : (
                        sub.score !== null && (
                          <div style={{ fontSize: 12 }}>
                            <strong>
                              Score: {sub.score} / {activeAssignment.maxScore}
                            </strong>
                            {sub.feedback && <span className="muted"> — {sub.feedback}</span>}
                          </div>
                        )
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================== TAB 5: PROMOTION / ROLLOVER ==================== */}
      {tab === 'promotion' && isHeadmaster && (
        <section className="card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 16 }}>Academic Year Promotion & Graduation</h2>
            <p className="muted" style={{ margin: '4px 0 0', fontSize: 13 }}>
              Bulk promote active students into the next class or graduate final-year students. Every rollover is logged in the school audit trail.
            </p>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <select
              className="input"
              value={promoAction}
              onChange={(e) => setPromoAction(e.target.value as 'PROMOTE' | 'GRADUATE')}
            >
              <option value="PROMOTE">Promote to Next Class</option>
              <option value="GRADUATE">Graduate Students</option>
            </select>

            <select
              className="input"
              aria-label="Source class"
              value={promoFromClass}
              onChange={(e) => setPromoFromClass(e.target.value)}
            >
              {allClassNames.map((c) => (
                <option key={c} value={c}>
                  From: {c}
                </option>
              ))}
            </select>

            {promoAction === 'PROMOTE' && (
              <input
                className="input"
                aria-label="Target class"
                placeholder="Target class (e.g. JHS 2)"
                value={promoToClass}
                onChange={(e) => setPromoToClass(e.target.value)}
              />
            )}

            <button
              type="button"
              className="btn primary"
              disabled={
                !authUser ||
                promoCandidates.length === 0 ||
                (promoAction === 'PROMOTE' && (!promoToClass.trim() || promoToClass.trim() === promoFromClass))
              }
              onClick={() => setPromoConfirmOpen(true)}
            >
              {promoAction === 'GRADUATE'
                ? `Graduate ${promoCandidates.length} Student(s)`
                : `Promote ${promoCandidates.length} Student(s) → ${promoToClass}`}
            </button>
          </div>

          {promoCandidates.length === 0 ? (
            <EmptyState
              title={`No active students in ${promoFromClass}`}
              description="Select another class with active students."
            />
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Student ID</th>
                  <th>Student Name</th>
                  <th>Current Class</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {promoCandidates.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <code>{s.id}</code>
                    </td>
                    <td>
                      <strong>{s.name}</strong>
                    </td>
                    <td>{s.class}</td>
                    <td>
                      <Badge value={s.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <ConfirmModal
            isOpen={promoConfirmOpen}
            title={
              promoAction === 'GRADUATE'
                ? `Graduate ${promoCandidates.length} student(s) from ${promoFromClass}?`
                : `Promote ${promoCandidates.length} student(s) from ${promoFromClass} to ${promoToClass}?`
            }
            message={
              promoAction === 'GRADUATE'
                ? `All ${promoCandidates.length} active student(s) in ${promoFromClass} will be marked GRADUATED.`
                : `All ${promoCandidates.length} active student(s) in ${promoFromClass} will be moved to ${promoToClass}.`
            }
            confirmLabel={promoting ? 'Processing…' : 'Confirm Rollover'}
            cancelLabel="Cancel"
            tone="primary"
            onConfirm={() => void handleConfirmPromotion()}
            onCancel={() => setPromoConfirmOpen(false)}
          />
        </section>
      )}
    </div>
  );
}
