import { createBrowserRouter, Navigate } from "react-router-dom";
import { type ReactNode } from "react";
import { ProtectedRoute, RequireAdmin, RequireModule } from "./RouteGuards";
import AppLayout from "./layout/AppLayout";
import DashboardPage from "../features/dashboard/DashboardPage";
import MotorcyclePage from "../features/motorcycle/MotorcyclePage";
import MedicalPage from "../features/medical/MedicalPage";
import ContentPage from "../features/content/ContentPage";
import GradesPage from "../features/grades/GradesPage";
import SubjectWeeksPage from "../features/grades/SubjectWeeksPage";
import WeekDetailPage from "../features/grades/WeekDetailPage";
import ProjectsPage from "../features/projects/ProjectsPage";
import ProjectWorkspacePage from "../features/projects/ProjectWorkspacePage";
import FinancePage from "../features/finance/FinancePage";
import AgencyFinancePage from "../features/agency-finance/AgencyFinancePage";
import ReportsPage from "../features/reports/ReportsPage";
import PasswordsPage from "../features/passwords/PasswordsPage";
import PipelinePage from "../features/pipeline/PipelinePage";
import LoginPage from "../features/auth/LoginPage";
import AdminPage from "../features/admin/AdminPage";
import BrainPage from "../features/brain/BrainPage";

const guard = (module: string, element: ReactNode) => (
  <RequireModule module={module}>{element}</RequireModule>
);

export const router = createBrowserRouter([
  {
    path: "/login",
    element: <LoginPage />,
  },
  {
    path: "/",
    element: (
      <ProtectedRoute>
        <AppLayout />
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <DashboardPage /> },
      { path: "motorcycle", element: guard("motorcycle", <MotorcyclePage />) },
      { path: "medical", element: guard("medical", <MedicalPage />) },
      { path: "content", element: guard("content", <ContentPage />) },
      { path: "grades", element: guard("grades", <GradesPage />) },
      {
        path: "grades/:subjectId/weeks",
        element: guard("grades", <SubjectWeeksPage />),
      },
      {
        path: "grades/:subjectId/weeks/:weekNumber",
        element: guard("grades", <WeekDetailPage />),
      },
      { path: "projects", element: guard("projects", <ProjectsPage />) },
      {
        path: "projects/:id",
        element: guard("projects", <ProjectWorkspacePage />),
      },
      { path: "finance", element: guard("finance", <FinancePage />) },
      { path: "agency-finance", element: guard("agency-finance", <AgencyFinancePage />) },
      { path: "reports", element: guard("reports", <ReportsPage />) },
      { path: "passwords", element: guard("passwords", <PasswordsPage />) },
      { path: "pipeline", element: guard("pipeline", <PipelinePage />) },
      {
        path: "brain",
        element: (
          <RequireModule module="brain">
            <BrainPage />
          </RequireModule>
        ),
      },
      {
        path: "admin",
        element: (
          <RequireAdmin>
            <AdminPage />
          </RequireAdmin>
        ),
      },
      // El chat ahora es una pestaña del dashboard
      { path: "chat", element: <Navigate to="/" replace /> },
    ],
  },
]);