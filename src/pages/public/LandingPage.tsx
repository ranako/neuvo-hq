import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Compass,
  DoorOpen,
  Hand,
  Layers,
  Moon,
  Sun,
  Users,
  Video,
} from 'lucide-react';
import { Avatar, BrandLogo, Button, PresenceLabel } from '../../components/ui';
import { useAppStore } from '../../stores/useAppStore';
import { useSpatialStore } from '../../stores/useSpatialStore';
import { useFirebase } from '../../contexts/FirebaseContext';
import { EMPLOYEE_AVATARS, HERO_LIVING_OFFICE_IMAGE } from '../../data/mockData';

const SPATIAL_ZONES = [
  {
    index: '01',
    name: 'Atrium & Reception',
    description:
      'Step into a sunlit travertine atrium with the concierge monolith, studio noticeboard, and live communications kiosk.',
    icon: Compass,
  },
  {
    index: '02',
    name: 'Glass Admin Cabins',
    description:
      'Four private architectural cabins for Niloy, Kenil, Shivam, and Aatmaja with live presence and online-only door access.',
    icon: DoorOpen,
  },
  {
    index: '03',
    name: 'Creative Studio & Departments',
    description:
      'Open collaboration tables connecting Management, Creative, Development, and Operations projects and tasks directly in 3D space.',
    icon: Layers,
  },
  {
    index: '04',
    name: 'Atelier & Conference Suites',
    description:
      'North-facing glass pavilions overlooking the reflecting courtyard for design critiques, reviews, and live team meetings.',
    icon: Video,
  },
];

export function LandingPage() {
  const navigate = useNavigate();
  const { preferences, toggleTheme } = useAppStore();
  const { isFirebaseSession } = useFirebase();
  const setSpaceDimension = useSpatialStore((s) => s.setSpaceDimension);
  const [knockState, setKnockState] = useState<'idle' | 'knocking' | 'accepted' | 'declined'>('idle');

  const handleEnterHQ = (dimension: '2d' | '3d' = '2d') => {
    setSpaceDimension(dimension);
    if (isFirebaseSession) {
      navigate('/app/office');
    } else {
      navigate('/login', { state: { from: '/app/office' } });
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F5F2] dark:bg-[#151615] text-[#191919] dark:text-[#F5F5F2]">
      {/* Minimal 3-Zone Architectural Top Bar */}
      <header className="sticky top-0 z-30 bg-[#F5F5F2]/94 dark:bg-[#151615]/94 border-b border-[#E5E2DC] dark:border-[#2A2C2A]">
        <div className="max-w-[1160px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <Link to="/" className="shrink-0">
            <BrandLogo />
          </Link>

          <nav className="hidden md:flex items-center gap-8 text-xs font-medium text-[#777C78] dark:text-[#A0A0A0]">
            <a
              href="#spaces"
              className="hover:text-[#191919] dark:hover:text-[#F5F5F2] transition-colors"
            >
              Spaces
            </a>
            <a
              href="#etiquette"
              className="hover:text-[#191919] dark:hover:text-[#F5F5F2] transition-colors"
            >
              Door Etiquette
            </a>
            <Link
              to="/login"
              className="hover:text-[#191919] dark:hover:text-[#F5F5F2] transition-colors"
            >
              Admin Sign In
            </Link>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle light or dark mode"
              className="p-2 rounded-lg text-[#777C78] hover:text-[#191919] dark:hover:text-[#F5F5F2] hover:bg-[#E5E2DC]/50 dark:hover:bg-[#242624] cursor-pointer"
            >
              {preferences.theme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
            <Button size="sm" onClick={() => handleEnterHQ('2d')}>
              {isFirebaseSession ? 'Enter Studio' : 'Sign In to Enter'}
            </Button>
          </div>
        </div>
      </header>

      {/* Spacious Architectural Entry Hero */}
      <section className="max-w-[1160px] mx-auto px-6 pt-16 pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#982D35] dark:text-[#F09BA1]">
              Neuvo Haus · Private Digital Headquarters
            </p>
            <h1 className="text-[clamp(2.5rem,4.6vw,3.8rem)] font-semibold tracking-tight leading-[1.04] [text-wrap:balance]">
              Your office. Without the walls.
            </h1>
            <p className="text-base text-[#777C78] dark:text-[#A0A0A0] max-w-lg leading-relaxed">
              Walk freely through Neuvo Haus’s minimal 3D studio. Visit colleagues at their glass
              cabins once they come online, knock before stepping inside, and collaborate live in
              real time.
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <Button size="lg" onClick={() => handleEnterHQ('2d')}>
                {isFirebaseSession ? 'Enter 2D Office' : 'Sign In · 2D Office'}{' '}
                <ArrowRight className="w-4 h-4" />
              </Button>
              <Button variant="outline" size="lg" onClick={() => handleEnterHQ('3d')}>
                {isFirebaseSession ? 'Explore 3D Space' : 'Sign In · 3D Space'}
              </Button>
              {!isFirebaseSession && (
                <Link to="/signup">
                  <Button variant="ghost" size="lg">
                    Activate Invite
                  </Button>
                </Link>
              )}
            </div>

            <div className="pt-4 border-t border-[#E5E2DC] dark:border-[#2A2C2A] flex flex-wrap gap-x-6 gap-y-2 text-xs text-[#777C78] dark:text-[#A0A0A0]">
              <span>WASD third-person exploration</span>
              <span>Mouse orbit & zoom</span>
              <span>Interactive glass cabins</span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-2xl overflow-hidden border border-[#E5E2DC] dark:border-[#2A2C2A] bg-white dark:bg-[#1B1D1B] shadow-arch-float">
              <div className="aspect-[16/10] w-full overflow-hidden bg-[#EAE6DF] dark:bg-[#191B19]">
                <img
                  src={HERO_LIVING_OFFICE_IMAGE}
                  alt="Neuvo Haus minimal 3D architectural studio environment"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="px-5 py-4 border-t border-[#E5E2DC] dark:border-[#2A2C2A] flex items-center justify-between gap-4 text-xs">
                <div className="flex items-center gap-2 text-[#777C78] dark:text-[#A0A0A0]">
                  <Users className="w-3.5 h-3.5 text-[#23865B]" />
                  <span className="font-medium text-[#191919] dark:text-[#F5F5F2]">
                    Main Studio HQ · Floor 01
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleEnterHQ('2d')}
                  className="text-[#982D35] dark:text-[#F09BA1] font-medium hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  Step inside <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Architectural Spaces Overview */}
      <section
        id="spaces"
        className="border-t border-[#E5E2DC] dark:border-[#2A2C2A] bg-white/70 dark:bg-[#191B19]/70"
      >
        <div className="max-w-[1160px] mx-auto px-6 py-20">
          <div className="max-w-xl">
            <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#777C78] dark:text-[#A0A0A0]">
              Spatial Architecture
            </p>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight mt-2">
              Every tool lives inside the studio.
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {SPATIAL_ZONES.map(({ index, name, description, icon: Icon }) => (
              <div
                key={index}
                className="p-6 rounded-2xl border border-[#E5E2DC] dark:border-[#2A2C2A] bg-[#F5F5F2]/80 dark:bg-[#151615] flex flex-col justify-between gap-6"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono text-[#777C78] dark:text-[#A0A0A0]">
                      {index}
                    </span>
                    <Icon className="w-4 h-4 text-[#191919] dark:text-[#F5F5F2]" />
                  </div>
                  <h3 className="text-sm font-semibold mt-4">{name}</h3>
                  <p className="text-xs text-[#777C78] dark:text-[#A0A0A0] mt-2 leading-relaxed">
                    {description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive Cabin Etiquette Preview */}
      <section id="etiquette" className="border-t border-[#E5E2DC] dark:border-[#2A2C2A]">
        <div className="max-w-[1160px] mx-auto px-6 py-20 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-4">
            <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#982D35] dark:text-[#F09BA1]">
              Door Etiquette
            </p>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight [text-wrap:balance]">
              Walk up. Knock quietly. Step inside when welcomed.
            </h2>
            <p className="text-sm text-[#777C78] dark:text-[#A0A0A0] leading-relaxed max-w-lg">
              Each glass cabin in the 3D headquarters reflects its owner’s real-time door policy —
              pivoting oak doors swing open when available, glow subtly when knocked on, and remain
              calmly closed during deep focus.
            </p>
          </div>

          <div className="lg:col-span-6 p-6 rounded-2xl border border-[#E5E2DC] dark:border-[#2A2C2A] bg-white dark:bg-[#1B1D1B] shadow-arch space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Avatar
                  src={EMPLOYEE_AVATARS.emp_shivam}
                  alt="Shivam"
                  initials="SH"
                  color="#23865B"
                  status="in_office"
                  size="md"
                />
                <div>
                  <p className="text-xs text-[#777C78] dark:text-[#A0A0A0]">West Cabin Gallery</p>
                  <h3 className="text-sm font-semibold">Shivam’s Cabin</h3>
                </div>
              </div>
              <PresenceLabel status="in_office" />
            </div>

            <div className="p-4 rounded-xl bg-[#F5F5F2] dark:bg-[#151615] border border-[#E5E2DC] dark:border-[#2A2C2A]">
              {knockState === 'idle' && (
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold">Door Policy · Knock Required</p>
                    <p className="text-xs text-[#777C78] dark:text-[#A0A0A0] mt-0.5">
                      Preview the doorway interaction before entering 3D space.
                    </p>
                  </div>
                  <Button size="sm" onClick={() => setKnockState('knocking')}>
                    <Hand className="w-3.5 h-3.5" /> Knock
                  </Button>
                </div>
              )}

              {knockState === 'knocking' && (
                <div className="space-y-3">
                  <p className="text-xs font-semibold text-[#982D35] dark:text-[#F09BA1]">
                    “Niloy is knocking at your cabin door.”
                  </p>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => setKnockState('accepted')}>
                      Open Door
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setKnockState('declined')}>
                      Decline
                    </Button>
                  </div>
                </div>
              )}

              {knockState === 'accepted' && (
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs font-medium text-[#23865B]">
                    Oak door swung open — welcome into Shivam’s Cabin.
                  </p>
                  <Button size="sm" variant="outline" onClick={() => setKnockState('idle')}>
                    Reset
                  </Button>
                </div>
              )}

              {knockState === 'declined' && (
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs font-medium text-[#777C78] dark:text-[#A0A0A0]">
                    Declined quietly — send a message at the Communications Console.
                  </p>
                  <Button size="sm" variant="outline" onClick={() => setKnockState('idle')}>
                    Reset
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Minimal Architectural Footer */}
      <footer className="border-t border-[#E5E2DC] dark:border-[#2A2C2A] bg-white/70 dark:bg-[#191B19]/70">
        <div className="max-w-[1160px] mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#777C78] dark:text-[#A0A0A0]">
          <div className="flex items-center gap-3">
            <BrandLogo />
            <span aria-hidden="true">·</span>
            <span>Neuvo Haus Internal Workplace</span>
          </div>
          <div className="flex items-center gap-5">
            <Link to="/login" className="hover:text-[#191919] dark:hover:text-[#F5F5F2]">
              Sign In
            </Link>
            <Link to="/signup" className="hover:text-[#191919] dark:hover:text-[#F5F5F2]">
              Activate Invite
            </Link>
            <span>© {new Date().getFullYear()} NEUVO</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
