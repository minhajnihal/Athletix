import { Outlet } from "react-router-dom";
import Navbar from "../components/navbar";
import Footer from "../components/footer";

function UserLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-zinc-950 text-zinc-100 min-w-0">
      <Navbar />
      <main className="flex-1 min-w-0">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}

export default UserLayout;
