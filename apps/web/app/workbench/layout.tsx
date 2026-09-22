import { AuthenticatedLayout } from "@/components/authenticated-layout";

const Layout = ({ children }: { children: React.ReactNode }) => (
  <AuthenticatedLayout admin>{children}</AuthenticatedLayout>
);

export default Layout;
