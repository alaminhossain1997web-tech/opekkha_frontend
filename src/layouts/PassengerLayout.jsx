import { Link, Outlet } from "react-router-dom";
import { useSelector } from "react-redux";

export default function PassengerLayout() {
  const user = useSelector((state) => state.auth.user);
  return (
    <div className="min-h-screen bg-[#F7F6F2] text-[#1C2333]">
      <header className="border-b border-[#1C2333]/10 bg-[#F7F6F2]">
        <nav className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
          <Link
            to="/"
            aria-label="Opekkha home"
            className="flex min-w-0 shrink-0 items-center gap-2 sm:gap-3"
          >
            <img
              src="/opekkha logo2.png"
              alt="Opekkha bus and location logo"
              className="h-10 w-14 shrink-0 rounded-lg object-contain sm:h-12 sm:w-[70px] md:h-14 md:w-[82px]"
            />
            <span className="text-xl font-black tracking-tight text-[#1C2333]">
              opekkha<span className="text-[#ff7f11]">.</span>
            </span>
          </Link>
          {user ? (
            <span className="ml-auto max-w-full truncate rounded-full bg-white px-3 py-2 text-xs font-semibold text-[#1C2333] sm:text-sm">
              Passenger account
            </span>
          ) : (
            <div className="ml-auto flex max-w-full items-center gap-1.5 sm:gap-2">
              <Link
                to="/login"
                className="rounded-xl px-2.5 py-2 text-sm font-bold text-[#1C2333] transition hover:text-[#ff7f11] sm:px-4"
              >
                Log in
              </Link>
              <Link
                to="/register"
                className="whitespace-nowrap rounded-xl bg-[#ff7f11] px-3 py-2.5 text-xs font-bold text-white transition hover:bg-[#e96d00] sm:px-4 sm:text-sm"
              >
                Create account
              </Link>
            </div>
          )}
        </nav>
      </header>
      <main>
        <Outlet />
      </main>
      <footer className="mx-auto max-w-6xl px-5 py-8 text-sm text-slate-500">
        Opekkha · Passenger bus discovery
      </footer>
    </div>
  );
}
