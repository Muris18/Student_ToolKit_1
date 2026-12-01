import React from 'react';
import { useRouter } from 'next/router';
import AppShell from '../components/AppShell';
import DashboardMain from '../features/dashboard/DashboardMain';
import ExamDates, { useExamDates } from '../features/dashboard/ExamDates';
import ProgressSummaryWidget from '../features/dashboard/ProgressSummaryWidget';
import UpcomingDeadlinesWidget from '../features/dashboard/UpcomingDeadlinesWidget';
import QuickActions from '../features/dashboard/QuickActions';
import ContinueCard from '../features/dashboard/ContinueCard';
import MonthCalendar from '../features/dashboard/MonthCalendar';
import TopicProgress from '../features/dashboard/TopicProgress';
import StudySpace from '../features/dashboard/StudySpace';

function Dashboard() {
  const router = useRouter();
  const exams = useExamDates();
  return (
    <>
      <DashboardMain examDates={exams.dates} />
      <ContinueCard />
      <ExamDates exams={exams} />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <MonthCalendar examDates={exams.dates} />
        <TopicProgress />
      </div>
      <StudySpace />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ProgressSummaryWidget />
        <UpcomingDeadlinesWidget onViewAll={() => router.push('/planner')} />
      </div>
      <QuickActions />
    </>
  );
}

// AppShell rāda saturu tikai pieslēgtam lietotājam, tāpēc datumus ielādē iekšējā komponente
export default function DashboardPage() {
  return (
    <AppShell>
      <Dashboard />
    </AppShell>
  );
}
