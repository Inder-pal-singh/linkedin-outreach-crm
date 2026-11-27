import { AppProvider } from "@/components/AppContext";
import Sidebar from "@/components/Sidebar";

// Static app shell: no server work per page switch. Sign-in is enforced by middleware.ts
// (valid session cookie) and by every API route (active user check); a 401 sends you to /login.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppProvider>
      <div className="flex min-h-screen flex-col lg:flex-row">
        <Sidebar />
        <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-7">{children}</main>
      </div>
    </AppProvider>
  );
}
