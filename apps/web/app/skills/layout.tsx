import { AuthenticatedLayout } from "@/components/authenticated-layout";

const Layout = ({ children }: { children: React.ReactNode }) => (
  <AuthenticatedLayout>{children}</AuthenticatedLayout>
);

export default Layout;
