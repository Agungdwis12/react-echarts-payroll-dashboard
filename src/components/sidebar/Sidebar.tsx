import React, { useState, useEffect, useRef, useLayoutEffect } from "react";

import { NavLink, useLocation, useNavigate } from "react-router-dom";

import { LayoutDashboard, FileBarChart, Wallet, ChartNoAxesCombined, Database, Home, ChevronDown, Users, UserRound, ClipboardPenLine, Menu, X, LogOut, KeyRound } from "lucide-react";

import { useAuth } from "../../contexts/AuthContext";

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
}

const Sidebar: React.FC<SidebarProps> = ({ collapsed, onToggle }) => {
  const { user, logout } = useAuth();

  const location = useLocation();
  const navigate = useNavigate();

  // ROLE
  const isAdmin = user?.role === "admin";
  const isEmployee = user?.role === "employee";

  // MOBILE STATE
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  // PERFORMANCE MENU STATE
  const isPerformanceManagementPage = location.pathname.startsWith("/dashboard/team-performance") || location.pathname.startsWith("/dashboard/my-performance") || location.pathname.startsWith("/dashboard/performance-input");

  const [teamPerformanceOpen, setTeamPerformanceOpen] = useState(isPerformanceManagementPage);

  const menuContainerRef = useRef<HTMLDivElement>(null);
  const previousScrollTopRef = useRef<number | null>(null);

  const showLabels = !collapsed || isMobile;
  const compact = collapsed && !isMobile;

  // MENU DATA
  const menus = [
    {
      to: "/home",
      label: "Home",
      title: "Home",
      Icon: Home,
    },
    {
      to: "/dashboard/kinerja-layanan",
      label: "Kinerja Layanan Divisi",
      title: "Kinerja Layanan Dashboard",
      Icon: LayoutDashboard,
    },
    {
      to: "/dashboard/bapp",
      label: "BAPP & Revenue",
      title: "BAPP & Revenue",
      Icon: FileBarChart,
    },
    {
      to: "/dashboard/cost",
      label: "Target & Cost",
      title: "Target & Cost",
      Icon: Wallet,
    },
    {
      to: "/dashboard/dms",
      label: "DMS",
      title: "Data Management System",
      Icon: Database,
    },
  ];

  // ADMIN MENU
  const visibleMenus = isAdmin ? menus : [];

  // DETECT MOBILE SCREEN
  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 767px)");

    const handleScreenChange = () => {
      setIsMobile(mediaQuery.matches);

      if (!mediaQuery.matches) {
        setMobileOpen(false);
      }
    };

    handleScreenChange();

    mediaQuery.addEventListener("change", handleScreenChange);

    return () => {
      mediaQuery.removeEventListener("change", handleScreenChange);
    };
  }, []);

  // CLOSE MOBILE DRAWER AND PROFILE MENU AFTER NAVIGATION
  useEffect(() => {
    setMobileOpen(false);
    setProfileMenuOpen(false);
  }, [location.pathname]);

  // CLOSE PROFILE MENU WITH ESCAPE
  useEffect(() => {
    if (!profileMenuOpen) return;

    const handleProfileEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setProfileMenuOpen(false);
    };

    window.addEventListener("keydown", handleProfileEscape);
    return () => window.removeEventListener("keydown", handleProfileEscape);
  }, [profileMenuOpen]);

  // CLOSE DRAWER WITH ESCAPE
  useEffect(() => {
    if (!mobileOpen) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
      }
    };

    window.addEventListener("keydown", handleEscape);

    return () => {
      window.removeEventListener("keydown", handleEscape);
    };
  }, [mobileOpen]);

  // PREVENT BACKGROUND SCROLL WHEN MOBILE DRAWER IS OPEN
  useEffect(() => {
    if (!mobileOpen) return;

    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileOpen]);

  // TOGGLE PERFORMANCE SUBMENU
  const togglePerformanceMenu = () => {
    previousScrollTopRef.current = menuContainerRef.current?.scrollTop ?? 0;

    setTeamPerformanceOpen((previous) => !previous);
  };

  // RESTORE MENU SCROLL POSITION
  useLayoutEffect(() => {
    const container = menuContainerRef.current;
    const previousScrollTop = previousScrollTopRef.current;

    if (container && previousScrollTop !== null) {
      const maxScroll = container.scrollHeight - container.clientHeight;

      container.scrollTop = Math.min(previousScrollTop, maxScroll);
    }

    previousScrollTopRef.current = null;
  }, [teamPerformanceOpen]);

  // AUTO OPEN PERFORMANCE SUBMENU
  useEffect(() => {
    if (isAdmin && isPerformanceManagementPage) {
      setTeamPerformanceOpen(true);
    }
  }, [isAdmin, isPerformanceManagementPage]);

  // LOGOUT
  const handleLogout = async () => {
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (error) {
      console.error("Logout error:", error);

      // AuthContext clears local user state in its finally block.
      navigate("/login", { replace: true });
    }
  };

  // MAIN MENU STYLE
  const mainMenuClass = (isActive: boolean) =>
    `relative box-border flex h-10 min-h-10 min-w-0 shrink-0
    items-center rounded-xl text-[12px] font-medium
    no-underline transition-all duration-200 ease-out
    ${compact ? "mx-auto h-11 min-h-11 w-11 justify-center px-0 [&>span]:!mx-0" : "w-full gap-3 px-3"}
    ${
      isActive
        ? "bg-gradient-to-r from-[#1b417e] to-[#172f58] text-[#f2f7ff] shadow-[inset_0_0_0_1px_rgba(70,136,255,0.12),0_6px_16px_rgba(0,0,0,0.15)] before:absolute before:bottom-2.5 before:left-0 before:top-2.5 before:w-[3px] before:rounded-r before:bg-[#3f8cff]"
        : "text-[#8397b0] hover:bg-[#17283d] hover:text-[#d9e4f0]"
    }
    max-md:h-11 max-md:min-h-11 max-md:rounded-xl`;

  // SUBMENU STYLE
  const subMenuClass = (isActive: boolean) =>
    `relative ml-4 box-border flex min-h-9 h-9 shrink-0
    items-center gap-2 rounded-lg px-3 text-[12px] font-medium
    no-underline transition-colors duration-200
    before:absolute before:-left-4 before:top-1/2
    before:h-px before:w-4 before:bg-[#34445d]
    ${isActive ? "bg-[#1b417e]/70 text-white" : "text-[#8397b0] hover:bg-[#17283d] hover:text-white"}`;

  // PERFORMANCE SELECTED STATE
  const isPerformanceSelected = isPerformanceManagementPage || teamPerformanceOpen;

  // USER INITIAL
  const userInitial = user?.name?.trim()?.charAt(0)?.toUpperCase() || "U";

  return (
    <>
      {/* MOBILE TOP BAR */}
      <div
        className="
          fixed inset-x-0 top-0 z-[1100]
          flex h-[60px] items-center justify-between
          border-b border-[#25364d]
          bg-[#101b2c]/95 px-4
          backdrop-blur-xl
          md:hidden
        "
      >
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-lg">
            <img src="/logo.svg" alt="Infomedia Logo" className="h-full w-full object-contain" />
          </div>

          <div className="flex flex-col leading-tight">
            <span className="text-[10px] font-medium tracking-wider text-[#8397b0]">INFOMEDIA</span>
            <strong className="text-sm font-bold text-white">NUSANTARA</strong>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((previous) => !previous)}
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileOpen}
          className="
            flex h-10 w-10 items-center justify-center
            rounded-xl border border-white/10
            bg-white/5 text-[#dce7f3]
            transition-colors hover:bg-white/10
          "
        >
          {mobileOpen ? <X size={21} /> : <Menu size={21} />}
        </button>
      </div>

      {/* MOBILE BACKDROP */}
      {mobileOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
          className="
            fixed inset-0 z-[1040]
            bg-black/60 backdrop-blur-[2px]
            md:hidden
          "
        />
      )}

      {/* SIDEBAR */}
      <aside
        className={`
          fixed inset-y-0 left-0 z-[1050]
          flex h-screen flex-col overflow-visible
          border-r border-[#25364d]
          bg-gradient-to-b from-[#101b2c] via-[#0d1828] to-[#0b1625]
          shadow-[8px_0_25px_rgba(0,0,0,0.18)]
          transition-[width,transform] duration-300 ease-in-out

          ${collapsed ? "md:w-[76px] lg:w-[76px]" : "md:w-[240px] lg:w-[280px]"}

          w-[min(85vw,300px)]

          ${mobileOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"}
        `}
      >
        {/* DESKTOP / TABLET HEADER */}
        <div
          className={`
            hidden min-h-[76px] items-center justify-between
            gap-2 border-b border-white/5 px-4 py-3 md:flex
            ${compact ? "min-h-[116px] flex-col justify-center gap-3 px-0 py-4" : ""}
          `}
        >
          <div className={`flex shrink-0 items-center justify-center overflow-hidden ${compact ? "h-12 w-12" : "h-[38px] w-[38px]"}`}>
            <img src="/logo.svg" alt="Infomedia Logo" className="block h-full w-full object-contain" />
          </div>

          {!compact && (
            <div className="flex min-w-0 flex-1 flex-col justify-center leading-[1.15]">
              <span className="text-[11px] font-medium tracking-[0.3px] text-[#8397b0]">INFOMEDIA</span>
              <strong className="overflow-hidden text-ellipsis whitespace-nowrap text-[15px] font-bold tracking-[0.3px] text-white">NUSANTARA</strong>
            </div>
          )}

          <button
            type="button"
            onClick={onToggle}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={`
              flex h-7 w-7 shrink-0 items-center justify-center
              rounded-lg border border-white/10 bg-white/5
              text-sm text-white/75 transition-colors
              hover:bg-white/10 hover:text-white
              ${compact ? "h-8 w-8 rounded-xl" : ""}
            `}
          >
            {collapsed ? "›" : "‹"}
          </button>
        </div>

        {/* MOBILE DRAWER HEADER */}
        <div className="flex min-h-[60px] items-center justify-between border-b border-white/5 px-4 md:hidden">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#8397b0]">Navigation Menu</span>

          <button type="button" onClick={() => setMobileOpen(false)} aria-label="Close sidebar" className="flex h-8 w-8 items-center justify-center rounded-lg text-[#a9bad0] hover:bg-white/10">
            <X size={18} />
          </button>
        </div>

        {/* MENU SCROLL CONTAINER */}
        <div
          ref={menuContainerRef}
          className={`
            flex min-h-0 flex-1 flex-col
            overflow-x-hidden overflow-y-auto
            px-3.5 py-4
            [scrollbar-color:#34475e_transparent]
            [scrollbar-width:thin]
            [&::-webkit-scrollbar]:w-[5px]
            [&::-webkit-scrollbar-track]:bg-transparent
            [&::-webkit-scrollbar-thumb]:rounded-full
            [&::-webkit-scrollbar-thumb]:bg-[#34475e]
            [overflow-anchor:none]
            ${compact ? "w-[calc(100%+5px)] -mr-[5px] px-0 py-5" : ""}
          `}
        >
          {showLabels && <p className="mb-2 ml-3 text-[10px] font-bold uppercase tracking-[0.08em] text-[#70839d]">MENU</p>}

          <nav className={`flex min-w-0 flex-col gap-2.5 ${compact ? "w-full items-center px-0" : "w-full items-stretch"}`}>
            {/* ADMIN MAIN MENUS */}
            {visibleMenus.slice(0, 4).map(({ to, label, title, Icon }) => (
              <NavLink key={to} to={to} title={title} className={({ isActive }) => mainMenuClass(isActive)}>
                {({ isActive }) => (
                  <>
                    <span className={`flex w-5 shrink-0 items-center justify-center ${isActive ? "text-[#61a0ff]" : "text-[#8ca1bb]"}`}>
                      <Icon size={20} strokeWidth={1.8} />
                    </span>

                    {showLabels && <span className="min-w-0 whitespace-nowrap">{label}</span>}
                  </>
                )}
              </NavLink>
            ))}

            {/* PERFORMANCE MANAGEMENT - ADMIN */}
            {isAdmin && (
              <div className="w-full min-w-0 flex-none">
                <button
                  type="button"
                  onClick={togglePerformanceMenu}
                  title="Performance Management"
                  aria-expanded={teamPerformanceOpen}
                  className={`
                    ${mainMenuClass(isPerformanceSelected)}
                    ${compact ? "!mx-auto !h-11 !w-11 !min-w-11 !justify-center !px-0" : "!w-full !min-w-full !max-w-full !gap-2 !px-3"}
                  `}
                  style={{
                    height: compact ? "44px" : "40px",
                    flexShrink: 0,
                  }}
                >
                  <span className={`flex w-5 shrink-0 items-center justify-center ${isPerformanceSelected ? "text-[#61a0ff]" : "text-[#8ca1bb]"}`}>
                    <ChartNoAxesCombined size={20} strokeWidth={1.8} />
                  </span>

                  {showLabels && (
                    <>
                      <span className="min-w-0 flex-1 whitespace-nowrap text-left text-[12px] font-semibold tracking-[-0.2px]">Performance Management</span>

                      <ChevronDown size={15} strokeWidth={2} className={`mr-1 shrink-0 text-[#a9bad0] transition-transform duration-200 ${teamPerformanceOpen ? "rotate-180" : ""}`} />
                    </>
                  )}
                </button>

                {/* PERFORMANCE SUBMENU */}
                <div
                  className={`
    grid transition-[grid-template-rows,opacity]
    duration-200 ease-in-out
    ${teamPerformanceOpen && showLabels ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}
  `}
                  aria-hidden={!teamPerformanceOpen || !showLabels}
                >
                  <div className="min-h-0 overflow-hidden">
                    <div className="relative ml-[29px] mb-1 mt-1 flex flex-col gap-0.5 py-1">
                      <span aria-hidden="true" className="absolute left-0 -top-1 bottom-[21px] w-px bg-[#34445d]" />

                      {/* TEAM PERFORMANCE */}
                      <NavLink to="/dashboard/team-performance" title="Team Performance" tabIndex={teamPerformanceOpen && showLabels ? 0 : -1} className={({ isActive }) => subMenuClass(isActive)}>
                        <Users size={16} className="shrink-0" />
                        <span className="whitespace-nowrap">Team Performance</span>
                      </NavLink>

                      {/* PERFORMANCE INPUT */}
                      <NavLink to="/dashboard/performance-input" title="Performance Input" tabIndex={teamPerformanceOpen && showLabels ? 0 : -1} className={({ isActive }) => subMenuClass(isActive)}>
                        <ClipboardPenLine size={16} className="shrink-0" />
                        <span className="whitespace-nowrap">Performance Input</span>
                      </NavLink>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* EMPLOYEE MENU */}
            {isEmployee && (
              <NavLink to="/dashboard/my-performance" title="My Performance" className={({ isActive }) => mainMenuClass(isActive)}>
                {({ isActive }) => (
                  <>
                    <span className={`flex w-5 shrink-0 items-center justify-center ${isActive ? "text-[#61a0ff]" : "text-[#8ca1bb]"}`}>
                      <UserRound size={20} strokeWidth={1.8} />
                    </span>

                    {showLabels && <span className="whitespace-nowrap">My Performance</span>}
                  </>
                )}
              </NavLink>
            )}

            {/* DMS - ADMIN */}
            {visibleMenus.slice(4).map(({ to, label, title, Icon }) => (
              <NavLink key={to} to={to} title={title} className={({ isActive }) => mainMenuClass(isActive)}>
                {({ isActive }) => (
                  <>
                    <span className={`flex w-5 shrink-0 items-center justify-center ${isActive ? "text-[#61a0ff]" : "text-[#8ca1bb]"}`}>
                      <Icon size={20} strokeWidth={1.8} />
                    </span>

                    {showLabels && <span className="whitespace-nowrap">{label}</span>}
                  </>
                )}
              </NavLink>
            ))}
          </nav>
        </div>

        {/* USER PROFILE & ACCOUNT MENU */}
        <div
          className={`
            relative mt-auto flex-none border-t border-[#22334a]
            px-3.5 py-3
            ${compact ? "flex justify-center px-2 py-4" : ""}
          `}
        >
          {/* PROFILE DROPDOWN */}
          {profileMenuOpen && (
            <div
              role="menu"
              aria-label="Account menu"
              className={`absolute z-[1200] overflow-hidden rounded-xl border border-[#2b405a] bg-[#142338] p-1.5 shadow-[0_12px_30px_rgba(0,0,0,0.35)] ${
                compact ? "bottom-3 left-full ml-3 w-[196px]" : "bottom-full left-0 right-0 mb-2 w-auto"
              }`}
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setProfileMenuOpen(false);
                  navigate("/dashboard/change-password");
                }}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[11px] font-medium text-[#c7d5e6] transition-colors hover:bg-white/5 hover:text-white"
              >
                <KeyRound size={13} strokeWidth={1.8} className="shrink-0 text-[#8ca1bb]" />
                <span>Ubah Password</span>
              </button>

              <div className="my-1 border-t border-[#2b405a]" />

              <button type="button" role="menuitem" onClick={handleLogout} className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[11px] font-medium text-red-400 transition-colors hover:bg-red-500/10">
                <LogOut size={13} strokeWidth={1.8} className="shrink-0" />
                <span>Keluar</span>
              </button>
            </div>
          )}


          {/* PROFILE CARD */}
          <button
            type="button"
            onClick={() => setProfileMenuOpen((previous) => !previous)}
            aria-expanded={profileMenuOpen}
            aria-haspopup="menu"
            aria-label="Buka menu akun"
            title="Menu akun"
            className={`
    flex min-h-11 w-full items-center gap-2.5
    border-0 bg-transparent px-1.5 py-2 text-left
    transition-colors
    hover:bg-transparent
    focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3f8cff]
    ${compact ? "mx-auto h-11 min-h-11 w-11 justify-center px-0 py-0" : ""}
  `}
          >
            {/* PROFILE AVATAR */}
            <div className="flex h-9 w-9 flex-none items-center justify-center rounded-full border border-[#405875] bg-gradient-to-br from-[#314d70] to-[#1b2d45] text-[11px] font-semibold text-[#e5eef9] shadow-sm">{userInitial}</div>

            {showLabels && (
              <div className="flex min-w-0 flex-1 flex-col gap-0.5 overflow-hidden">
                <span className="overflow-hidden text-ellipsis whitespace-nowrap text-[11px] font-semibold text-[#edf3f9]">{user?.name ?? "Payroll User"}</span>

                <span className="whitespace-nowrap text-[10px] text-[#8397b0]">{isAdmin ? "Administrator" : isEmployee ? "Payroll Employee" : "Payroll User"}</span>
              </div>
            )}

            {showLabels && <ChevronDown size={14} strokeWidth={1.8} className={`shrink-0 text-[#8397b0] transition-transform duration-200 ${profileMenuOpen ? "rotate-180" : ""}`} />}
          </button>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
