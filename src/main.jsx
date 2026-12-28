import './randomUuidPolyfill.js';
import React, { createContext, useContext, useState, useEffect, useLayoutEffect, useRef } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Routes, Route, Link, useLocation, useNavigate } from 'react-router-dom';
import { signInWithPopup, signOut, onAuthStateChanged } from "firebase/auth";
import {
  doc,
  getDoc,
  collection,
  getDocs,
  addDoc,
  query,
  where,
  orderBy,
  limit,
  updateDoc,
  setDoc,
  onSnapshot
} from "firebase/firestore";
import { Loader2, ShieldAlert, Users, X, Bell, Bug, ChevronDown, Globe, LogOut, Swords } from 'lucide-react';
import TrialErrorBoundary from './features/trial-home/TrialErrorBoundary.jsx';

// Import your components and firebase
import { lazyRoom } from './features/trial-home/roomLoaders.js';
import LoadingBar from './features/trial-home/LoadingBar.jsx';

const App = React.lazy(() => import('./App.jsx'));
const DseTrend = React.lazy(() => import('./DseTrend.jsx'));
const PdfTool = React.lazy(() => import('./PdfTool.jsx'));
const Record = React.lazy(() => import('./Record.jsx'));
const Marks = React.lazy(() => import('./Marks.jsx'));
const DesignatedAssessments = React.lazy(
  () => import('./DesignatedAssessments.jsx')
);
const ArchiveVersionAssignments = React.lazy(
  () => import('./ArchiveVersionAssignments.jsx')
);
const VersionPdfPage = React.lazy(() => import('./VersionPdf.jsx'));
const StudentDashboard = React.lazy(() => import('./StudentDashboard.jsx'));
const List = React.lazy(() => import('./List.jsx'));
const Exercises = React.lazy(() => import('./Exercises.jsx'));
const ExerciseRunner = React.lazy(() => import('./ExerciseRunner.jsx'));
const LotteryMachine = React.lazy(() => import('./LotteryMachine.jsx'));
const Timetable = React.lazy(() => import('./Timetable.jsx'));
const KnowledgeTest = React.lazy(() => import('./features/knowledge-test/KnowledgeTest.jsx'));
const TrialHome = lazyRoom('home');
const BriefingRoom = lazyRoom('briefing');
const FieldNotesRoom = lazyRoom('notes');
const ServiceRecordRoom = lazyRoom('record');
const ArchiveSearchRoom = lazyRoom('search');
const SimulationRoom = lazyRoom('simulations');
const LoginTrial = lazyRoom('login');
const IntelligenceRoom = lazyRoom('intel');

const MarkingSchemeGenerator = React.lazy(
  () => import('./features/marking-scheme/MarkingSchemeGenerator.jsx')
);
import { LanguageProvider, useLanguage } from './LanguageContext.jsx'; // <-- NEW IMPORT
import { BookX } from 'lucide-react'; // Ensure BookX is imported for the dock
import { auth, db, googleProvider } from './firebase.js';
import './index.css';
import './archive-responsive.css';
import './dashboard-record-responsive.css';
import usePhoneLayout from './usePhoneLayout.js';
import SiteNavigation from './SiteNavigation.jsx';
import InstallAppButton from './InstallAppButton.jsx';
import {
  KnowledgeResolutionNotice
} from './features/knowledge-test/KnowledgeQuestionReports.jsx';

const SUPER_ADMIN = "clng@ktls.edu.hk";

const PeaceTableGame = React.lazy(
  () => import("./features/peace-table/PeaceTableGame.jsx")
);

const GirlNextDoorGame = React.lazy(
  () => import("./features/girl-next-door/GirlNextDoorGame.jsx")
);

function PublicGameBoundary({ children }) {
  return (
    <Routes>
      <Route
        path="/peace-table"
        element={
          <React.Suspense
            fallback={
              <div
                role="status"
                style={{
                  minHeight: "100dvh",
                  display: "grid",
                  placeItems: "center",
                  background: "#090b09",
                  color: "#eee3ca",
                  fontFamily: "Georgia, serif",
                }}
              >
                Opening the conference…
              </div>
            }
          >
            <PeaceTableGame />
          </React.Suspense>
        }
      />

      <Route
        path="/girl-next-door"
        element={
          <React.Suspense
            fallback={
              <div
                role="status"
                style={{
                  minHeight: "100dvh",
                  display: "grid",
                  placeItems: "center",
                  background: "#0b100d",
                  color: "#eee3ca",
                  fontFamily: "Georgia, serif",
                }}
              >
                Opening the story…
              </div>
            }
          >
            <GirlNextDoorGame />
          </React.Suspense>
        }
      />

      <Route
        path="/girl-next-door"
        element={
          <React.Suspense fallback={<div role="status">Opening the story…</div>}>
            <GirlNextDoorGame />
          </React.Suspense>
        }
      />

      <Route path="*" element={children} />
    </Routes>
  );
}

// ==========================================
// 1. GLOBAL AUTHENTICATION CONTEXT
// ==========================================
const AuthContext = createContext(null);

const AuthProvider = ({ children }) => {
  const isPhoneLayout = usePhoneLayout();
  const [realUser, setRealUser] = useState(null);
  const [impersonatedEmail, setImpersonatedEmail] = useState(null);
  const [debugTime, setDebugTime] = useState(null); // <-- NEW: Debug Time State
  const [authLoading, setAuthLoading] = useState(true);
  const [localSessionId] = useState(() => Math.random().toString(36).substring(2, 15));

  useEffect(() => {
    let sessionUnsubscribe = null;
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        const email = currentUser.email.toLowerCase().trim();
        let isAdmin = false;
        let isAuthorized = false;
        let userRole = null;

        if (email === SUPER_ADMIN) {
          isAdmin = true;
          isAuthorized = true;
          userRole = 'admin';
        }

        try {
          const userRoleRef = doc(db, "user_roles", email);
          const userRoleSnap = await getDoc(userRoleRef);

          if (userRoleSnap.exists()) {
            const roleData = userRoleSnap.data();
            userRole = roleData.role;
            isAuthorized = true; // Any user in the database gets basic access

            if (roleData.role === 'admin') isAdmin = true;
          }
        } catch (error) {
          console.error("Error fetching user role:", error);
        }

        setRealUser({
          uid: currentUser.uid,
          email: email,
          displayName: currentUser.displayName,
          isAdmin: isAdmin,
          role: userRole,
          isAuthorized: isAuthorized
        });

        // Single Device Login Logic (Only for non-admins)
        if (!isAdmin) {
          const progressRef = doc(db, "user_progress", email);
          setDoc(progressRef, { currentSessionId: localSessionId }, { merge: true });

          sessionUnsubscribe = onSnapshot(progressRef, (docSnap) => {
            if (docSnap.exists()) {
              const dbSessionId = docSnap.data().currentSessionId;
              if (dbSessionId && dbSessionId !== localSessionId) {
                alert("You have been logged out because your account was accessed from another device.");
                signOut(auth);
              }
            }
          });
        }

      } else {
        setRealUser(null);
        setImpersonatedEmail(null);
        if (sessionUnsubscribe) sessionUnsubscribe();
      }
      setAuthLoading(false);
    });
    return () => {
      unsubscribe();
      if (sessionUnsubscribe) sessionUnsubscribe();
    };
  }, [localSessionId]);

  // --- NEW: ACTIVE VIEWING TRACKER ---
  useEffect(() => {
    // Do not track if not logged in, or if it is the Super Admin
    if (!realUser || realUser.email === SUPER_ADMIN) return;

    const email = realUser.email;
    let isActive = true;
    let sessionStartTime = Date.now();
    let lastActiveTime = Date.now();
    let logDocId = null;
    let checkInterval;

    const logAccess = async () => {
      try {
        const docRef = await addDoc(collection(db, "login_logs"), {
          email: email,
          action: 'Active Viewing',
          timestamp: new Date().toISOString()
        });
        logDocId = docRef.id;
      } catch (e) { console.warn("Log access error:", e); }
    };

    const saveDuration = async () => {
      if (!logDocId) return;
      const durationMs = Date.now() - sessionStartTime;
      const minutes = Math.floor(durationMs / 60000);

      if (minutes >= 1) {
        const hours = Math.floor(minutes / 60);
        const mins = minutes % 60;
        const timeString = hours > 0 ? `${hours} hour(s) ${mins} minutes` : `${minutes} minutes`;

        try {
          await updateDoc(doc(db, "login_logs", logDocId), {
            action: `Active Viewing (${timeString})`
          });
        } catch (e) { console.warn("Update duration error:", e); }
      }
    };

    // 1. Log immediately when user mounts/logs in
    logAccess();

    // 2. Activity updater (invisible to user)
    const updateActivity = () => {
      lastActiveTime = Date.now();
      if (!isActive) {
        isActive = true;
        sessionStartTime = Date.now();
        logAccess();
      }
    };

    // 3. Save duration reliably when user closes tab, switches tabs, or minimizes browser
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && isActive) {
        saveDuration();
      }
    };

    window.addEventListener('mousemove', updateActivity, { passive: true });
    window.addEventListener('keydown', updateActivity, { passive: true });
    window.addEventListener('click', updateActivity, { passive: true });
    window.addEventListener('scroll', updateActivity, { passive: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // 4. Update every 5 minutes (reduced from 1 minute to save Firebase writes)
    checkInterval = setInterval(() => {
      if (isActive) {
        saveDuration();
        // Check for 1-hour inactivity
        if (Date.now() - lastActiveTime > 60 * 60 * 1000) {
          isActive = false;
        }
      }
    }, 5 * 60000); // 5 minutes

    return () => {
      window.removeEventListener('mousemove', updateActivity);
      window.removeEventListener('keydown', updateActivity);
      window.removeEventListener('click', updateActivity);
      window.removeEventListener('scroll', updateActivity);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearInterval(checkInterval);

      if (isActive) saveDuration();
    };
  }, [realUser]);
  // --- END NEW ---

  const loginWithGoogle = async () => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const email = result.user.email.toLowerCase().trim();
      try {
        await addDoc(collection(db, "login_logs"), {
          email: email,
          timestamp: new Date().toISOString()
        });
      } catch (logError) {
        console.warn("Could not save login record:", logError.message);
      }
    } catch (error) {
      console.error("Login failed", error);
      alert("Login failed: " + error.message);
    }
  };

  const logout = () => {
    setImpersonatedEmail(null);
    signOut(auth);
  };

  // Debugging changes the displayed account only.
  // Firebase requests still use the real signed-in account.
  const canImpersonate =
    realUser?.email === SUPER_ADMIN && !isPhoneLayout;

  useEffect(() => {
    if (isPhoneLayout) {
      setImpersonatedEmail(null);
      setDebugTime(null);
    }
  }, [isPhoneLayout]);

  const debugTarget =
    canImpersonate && impersonatedEmail
      ? (
        typeof impersonatedEmail === 'string'
          ? { email: impersonatedEmail }
          : impersonatedEmail
      )
      : null;

  const viewingEmail = String(
    debugTarget?.email || realUser?.email || ''
  ).toLowerCase().trim();

  const viewingIsSuperAdmin = viewingEmail === SUPER_ADMIN;

  // Do not inherit the real superadmin's role while impersonating.
  const viewingRole = viewingIsSuperAdmin
    ? 'admin'
    : (
      debugTarget
        ? debugTarget.role || null
        : realUser?.role || null
    );

  const user = realUser
    ? {
      ...realUser,
      email: viewingEmail,
      role: viewingRole,
      isAdmin: viewingRole === 'admin',
      isSuperAdmin: viewingIsSuperAdmin,
      isAuthorized: viewingIsSuperAdmin || (
        debugTarget
          ? Boolean(debugTarget.role)
          : Boolean(realUser.isAuthorized)
      ),
      isImpersonating: Boolean(debugTarget),
      displayName: debugTarget
        ? `[DEBUG] ${debugTarget.englishName ||
        viewingEmail.split('@')[0]
        }`
        : realUser.displayName
    }
    : null;

  return (
    <AuthContext.Provider value={{ user, realUser, authLoading, loginWithGoogle, logout, impersonatedEmail, setImpersonatedEmail, debugTime, setDebugTime }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);

// ==========================================
// 2. PROTECTED ADMIN ROUTE
// ==========================================
const ProtectedAdminRoute = ({ children }) => {
  const { user, authLoading } = useAuth();

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="animate-spin text-blue-600" size={40} />
      </div>
    );
  }

  if (!user?.isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center py-20 bg-slate-50 min-h-screen">
        <ShieldAlert size={64} className="mb-4 text-red-400" />
        <h2 className="text-2xl font-bold text-slate-800 mb-2">Access Denied</h2>
        <p className="text-slate-500">You must be an administrator to access this page.</p>
      </div>
    );
  }

  return children;
};

// Trial pages: gated on the real signed-in account so the superadmin can still
// preview them while impersonating a student or on a phone.
const SuperAdminTrialRoute = ({ children }) => {
  const { realUser, authLoading } = useAuth();
  const { language } = useLanguage();
  const loadingLabel = language === 'zh' ? '正在進入房間…' : 'Entering the room…';

  if (authLoading) {
    return <LoadingBar fullScreen label={loadingLabel} />;
  }

  if (String(realUser?.email || '').toLowerCase().trim() !== SUPER_ADMIN) {
    return (
      <div className="flex flex-col items-center justify-center py-20 bg-slate-50 min-h-screen">
        <ShieldAlert size={64} className="mb-4 text-red-400" />
        <h2 className="text-2xl font-bold text-slate-800 mb-2">Access Denied</h2>
        <p className="text-slate-500">This trial page is only available to the superadmin.</p>
      </div>
    );
  }

  return (
    <TrialErrorBoundary>
      <React.Suspense fallback={<LoadingBar fullScreen label={loadingLabel} />}>{children}</React.Suspense>
    </TrialErrorBoundary>
  );
};

// ==========================================
// 3. LAYOUT COMPONENT
// ==========================================
const Layout = ({ children }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, realUser, loginWithGoogle, logout, impersonatedEmail, setImpersonatedEmail, debugTime, setDebugTime } = useAuth();
  const { language, setLanguage, t } = useLanguage();

  const isPhoneLayout = usePhoneLayout();

  const canUseSuperAdminTools = Boolean(
    realUser?.email === SUPER_ADMIN &&
    realUser?.isAuthorized &&
    realUser?.isAdmin &&
    !isPhoneLayout
  );

  // Unlike the other superadmin tools, the trial home is also needed on phones.
  const isTrialViewer = String(realUser?.email || '').toLowerCase().trim() === SUPER_ADMIN;

  const [showUsersModal, setShowUsersModal] = useState(false);
  const [showDebugModal, setShowDebugModal] = useState(false);
  const [debugGroups, setDebugGroups] = useState({});
  const [expandedDebugGroups, setExpandedDebugGroups] = useState({});
  const [debugSearch, setDebugSearch] = useState('');

  const fetchDebugStudents = async () => {
    try {
      // Fetch both students and registered user roles
      const [studentsSnap, rolesSnap] = await Promise.all([
        getDocs(collection(db, "students")),
        getDocs(collection(db, "user_roles"))
      ]);

      const studentsData = studentsSnap.docs.map(d => d.data());

      // The user_roles document ID identifies the account.
      // Do not let an email field inside the document override it.
      const rolesData = rolesSnap.docs.map(d => ({
        ...d.data(),
        email: d.id.toLowerCase().trim()
      }));

      // Group by Class/Group or Role
      const groups = {};

      rolesData.forEach(roleDoc => {
        // Removed the "skip admins" check so superadmin can impersonate admins

        const studentMatch = studentsData.find(s => s.email?.toLowerCase() === roleDoc.email);

        // If it's a student, group by class. Otherwise, group by their role name.
        const groupName = studentMatch?.className || `Role: ${roleDoc.role}`;
        const displayName = studentMatch?.englishName || roleDoc.email.split('@')[0];

        if (!groups[groupName]) groups[groupName] = [];
        groups[groupName].push({
          email: roleDoc.email,
          englishName: displayName,
          className: groupName,
          role: roleDoc.role
        });
      });

      setDebugGroups(groups);
    } catch (e) { console.error(e); }
  };

  useEffect(() => {
    if (showDebugModal && canUseSuperAdminTools) {
      fetchDebugStudents();
    }
  }, [showDebugModal, canUseSuperAdminTools]);
  const [systemUsers, setSystemUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

  // --- NEW: Admin Logs State & Fetch (3-Day Limit & Badge) ---
  const [showAdminLogs, setShowAdminLogs] = useState(false);
  const [adminLogs, setAdminLogs] = useState([]);
  const [unreadAdminLogs, setUnreadAdminLogs] = useState(0);
  const [loadingAdminLogs, setLoadingAdminLogs] = useState(false);

  const fetchAdminLogs = async () => {
    setLoadingAdminLogs(true);

    try {
      const threeDaysAgo = new Date();
      threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);

      const [recentSnapshot, reportSnapshot] = await Promise.all([
        getDocs(
          query(
            collection(db, "admin_logs"),
            orderBy("timestamp", "desc"),
            limit(50)
          )
        ),

        // Open Knowledge Test report logs are removed only when
        // the backend resolves the corresponding student report.
        getDocs(
          query(
            collection(db, "admin_logs"),
            where("type", "==", "KNOWLEDGE_REPORT")
          )
        )
      ]);

      const merged = new Map();

      recentSnapshot.docs.forEach(document => {
        const data = document.data();

        if (new Date(data.timestamp) >= threeDaysAgo) {
          merged.set(document.id, {
            ...data,
            id: document.id
          });
        }
      });

      reportSnapshot.docs.forEach(document => {
        merged.set(document.id, {
          ...document.data(),
          id: document.id
        });
      });

      const fetchedLogs = [...merged.values()].sort((a, b) =>
        String(b.timestamp || "").localeCompare(
          String(a.timestamp || "")
        )
      );

      setAdminLogs(fetchedLogs);

      setUnreadAdminLogs(
        fetchedLogs.filter(log => !log.viewed).length
      );
    } catch (error) {
      console.error("Error fetching admin logs:", error);
    } finally {
      setLoadingAdminLogs(false);
    }
  };

  // Mark as viewed when opening the panel
  useEffect(() => {
    if (showAdminLogs && unreadAdminLogs > 0) {
      adminLogs.forEach(async (log) => {
        if (!log.viewed) {
          try { await updateDoc(doc(db, "admin_logs", log.id), { viewed: true }); } catch (e) { console.error(e); }
        }
      });
      setUnreadAdminLogs(0);
    }
  }, [showAdminLogs]);

  useEffect(() => {
    if (canUseSuperAdminTools && user?.email === SUPER_ADMIN) {
      fetchAdminLogs();
    }
  }, [canUseSuperAdminTools, user?.email, showAdminLogs]);

  useEffect(() => {
    if (!canUseSuperAdminTools) {
      setShowDebugModal(false);
      setShowAdminLogs(false);
      setShowUsersModal(false);
      setDebugGroups({});
      setSystemUsers([]);
      setAdminLogs([]);
      setUnreadAdminLogs(0);
    }
  }, [canUseSuperAdminTools]);
  // --- END NEW ---

  const fetchSystemUsers = async () => {
    setLoadingUsers(true);
    try {
      // Fetch the latest 100 login logs
      const logsQuery = query(collection(db, "login_logs"), orderBy("timestamp", "desc"), limit(100));
      const logsSnap = await getDocs(logsQuery);

      // Fetch roles and students to map identities
      const rolesSnap = await getDocs(collection(db, "user_roles"));
      const studentsSnap = await getDocs(collection(db, "students"));

      const rolesData = {};
      rolesSnap.docs.forEach(d => { rolesData[d.id] = d.data().role; });
      const studentsData = studentsSnap.docs.map(d => d.data());

      const threeDaysAgo = new Date();
      threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);

      const logsList = [];
      logsSnap.docs.forEach(docSnap => {
        const data = docSnap.data();
        const logDate = new Date(data.timestamp);

        if (logDate >= threeDaysAgo) {
          const email = data.email;
          const linkedStudent = studentsData.find(s => s.email === email);

          // Format: YYYY-MM-DD HH:MM:SS
          const formattedTime = logDate.toLocaleString('en-GB', {
            year: 'numeric', month: '2-digit', day: '2-digit',
            hour: '2-digit', minute: '2-digit', second: '2-digit'
          });

          logsList.push({
            email: email,
            timestamp: formattedTime,
            role: rolesData[email] || 'No Role',
            studentName: linkedStudent ? `${linkedStudent.englishName} (${linkedStudent.className})` : null,
            action: data.action || 'Login'
          });
        }
      });

      setSystemUsers(logsList);
    } catch (error) {
      console.error("Error fetching login logs:", error);
    }
    setLoadingUsers(false);
  };

  useEffect(() => {
    if (showUsersModal && canUseSuperAdminTools) {
      fetchSystemUsers();
    }
  }, [showUsersModal, canUseSuperAdminTools]);

  const isSearch = location.pathname === '/';
  const isTrend = location.pathname === '/trend';
  const isPdf = location.pathname === '/pdf';
  const isRecord = location.pathname === '/record';
  const isMarks = location.pathname === '/marks';
  const isDashboard = location.pathname === '/dashboard';
  const isList = location.pathname === '/list';
  const isLottery = location.pathname === '/lottery';
  const isTimetable = location.pathname === '/timetable';
  const isExerciseRunner = location.pathname.startsWith('/exercise/');
  // Trial game screens run full-screen with their own in-game navigation.
  const isTrialGame = location.pathname.startsWith('/trial-home');
  const hideNavBar = isExerciseRunner || isLottery || isTrialGame;
  const headerRef = useRef(null);

  // The bar's height changes with the window, so sticky page content
  // reads it from --site-header-height.
  useLayoutEffect(() => {
    const header = headerRef.current;
    if (!header) return;

    const root = document.documentElement;
    const observer = new ResizeObserver(() => {
      root.style.setProperty('--site-header-height', `${header.offsetHeight}px`);
    });

    observer.observe(header);

    return () => {
      observer.disconnect();
      root.style.removeProperty('--site-header-height');
    };
  }, [hideNavBar]);

  const [currentClass, setCurrentClass] = useState(null);

  useEffect(() => {
    if (!user?.isAdmin) return;

    let interval;
    const checkTimetable = async () => {
      try {
        const docRef = doc(db, "admin_timetables", user.email);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          const data = docSnap.data();
          const mappings = data.mappings || {};
          const schedule = data.schedule || [];

          const updateCurrentClass = () => {
            // Use debugTime if it exists, otherwise use real current time
            const now = debugTime ? new Date(debugTime) : new Date();
            const day = now.getDay(); // 0 = Sun, 1 = Mon, ..., 5 = Fri
            const daysMap = { 1: 'Mon', 2: 'Tue', 3: 'Wed', 4: 'Thu', 5: 'Fri' };
            const todayStr = daysMap[day];

            if (!todayStr) {
              setCurrentClass(null);
              return;
            }

            const currentTimeStr = now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');

            const activeLesson = schedule.find(lesson => {
              return lesson.day === todayStr && currentTimeStr >= lesson.start && currentTimeStr <= lesson.end;
            });

            if (activeLesson && mappings[activeLesson.label]) {
              setCurrentClass(mappings[activeLesson.label]);
            } else {
              setCurrentClass(null);
            }
          };

          updateCurrentClass();
          interval = setInterval(updateCurrentClass, 60000); // Check every minute
        }
      } catch (e) {
        console.error("Error checking timetable", e);
      }
    };

    checkTimetable();
    return () => { if (interval) clearInterval(interval); };
  }, [user?.email, user?.isAdmin, debugTime]);

  return (
    <div
      className="site-shell min-h-screen bg-slate-50 flex flex-col font-sans relative"
      data-phone-layout={isPhoneLayout ? 'true' : 'false'}
      style={
        isMarks
          ? {
            height: '100dvh',
            minHeight: 0,
            overflow: 'hidden'
          }
          : undefined
      }
    >
      {currentClass && !hideNavBar && !isPhoneLayout && !isMarks && (
        <div className="fixed bottom-6 left-1/2 transform -translate-x-1/2 bg-white/95 backdrop-blur-md shadow-2xl border border-blue-200 px-6 py-3 rounded-full z-[100] flex items-center gap-6">
          <div className="flex flex-col items-end border-r border-gray-200 pr-4">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Ongoing Lesson</span>
            <span className="text-lg font-extrabold text-blue-700">{currentClass}</span>
          </div>
          <Link to={`/record?class=${encodeURIComponent(currentClass)}`} className="flex flex-col items-center text-gray-600 hover:text-blue-600 transition-colors group">
            <div className="bg-gray-100 p-2 rounded-full group-hover:bg-blue-100 transition-colors"><BookX size={20} /></div>
            <span className="text-[10px] font-bold mt-1">Record</span>
          </Link>
          <Link to={`/marks?class=${encodeURIComponent(currentClass)}&studentView=true`} className="flex flex-col items-center text-gray-600 hover:text-blue-600 transition-colors group">
            <div className="bg-gray-100 p-2 rounded-full group-hover:bg-blue-100 transition-colors"><Users size={20} /></div>
            <span className="text-[10px] font-bold mt-1">Marks</span>
          </Link>
          <Link to={`/lottery?class=${encodeURIComponent(currentClass)}`} className="flex flex-col items-center text-gray-600 hover:text-blue-600 transition-colors group">
            <div className="bg-gray-100 p-2 rounded-full group-hover:bg-blue-100 transition-colors"><Globe size={20} /></div>
            <span className="text-[10px] font-bold mt-1">Lottery</span>
          </Link>
        </div>
      )}
      {!hideNavBar && (
        <div ref={headerRef} className="site-header bg-white border-b border-slate-200 sticky top-0 z-50 px-4 md:px-8 pt-4 shadow-sm shrink-0">
          <div className="max-w-7xl mx-auto">
            <div className="site-header-row flex justify-between items-center mb-4">
              <div className="site-brand flex min-w-0 items-center gap-2 md:gap-4">
                <h1 className="site-title min-w-0 font-bold text-xl text-slate-800 tracking-tight">
                  <Link
                    to="/"
                    aria-label="Return to the History Archive search-engine homepage"
                    className="block truncate hover:text-blue-600 transition-colors rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  >
                    {t("HISTORY ARCHIVE")}
                  </Link>
                </h1>

                <button
                  type="button"
                  onClick={() => setLanguage(language === 'en' ? 'zh' : 'en')}
                  className="site-language shrink-0 flex items-center justify-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-3 py-2 rounded-md border border-blue-700"
                  title="Change Language"
                  aria-label={
                    language === 'en'
                      ? 'Switch to Traditional Chinese'
                      : 'Switch to English'
                  }
                >
                  {!isPhoneLayout && <Globe size={14} />}

                  {isPhoneLayout
                    ? language === 'en' ? '中' : 'EN'
                    : language === 'en' ? '繁體中文' : 'English'}
                </button>

                <InstallAppButton
                  language={language}
                  compact={isPhoneLayout}
                  className="shrink-0 flex items-center justify-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold px-3 py-2 rounded-md border border-emerald-800"
                />
              </div>

              {/* User Profile / Login */}
              <div className="site-account shrink-0">
                {user ? (
                  <div className="flex items-center gap-3">
                    {isTrialViewer && (
                      <Link
                        to="/trial-home"
                        className={`p-1.5 rounded-md transition-colors ${location.pathname.startsWith('/trial-home') ? 'text-emerald-700 bg-emerald-50' : 'text-slate-400 hover:text-emerald-700 hover:bg-emerald-50'}`}
                        title="Trial game home page (superadmin only)"
                        aria-label="Trial game home page"
                      >
                        <Swords size={18} />
                      </Link>
                    )}
                    {canUseSuperAdminTools && (
                      <div className="relative flex items-center gap-2">
                        {/* Debug Mode Button */}
                        <div className="relative">
                          <button onClick={() => { setShowDebugModal(!showDebugModal); setShowAdminLogs(false); setShowUsersModal(false); }} className={`p-1.5 rounded-md transition-colors ${impersonatedEmail ? 'text-amber-600 bg-amber-100 animate-pulse' : showDebugModal ? 'text-amber-600 bg-amber-50' : 'text-slate-400 hover:text-amber-600 hover:bg-amber-50'}`} title="Debug Mode (Impersonate Student)">
                            <Bug size={18} />
                          </button>

                          {showDebugModal && (
                            <div className="absolute right-0 mt-2 bg-white rounded-xl shadow-2xl border border-slate-200 w-80 max-h-[60vh] flex flex-col z-[100]">
                              <div className="flex justify-between items-center p-3 border-b border-slate-200 bg-slate-50 rounded-t-xl">
                                <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                                  <Bug size={16} className="text-amber-600" /> Debug Mode
                                </h2>
                                <button onClick={() => setShowDebugModal(false)} className="text-slate-400 hover:text-slate-600"><X size={16} /></button>
                              </div>
                              <div className="p-3 flex flex-col gap-3 overflow-hidden flex-1">
                                {impersonatedEmail ? (
                                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-center">
                                    <p className="text-xs text-amber-800 mb-2">Currently impersonating:</p>
                                    <p className="text-sm font-bold text-amber-900 mb-3 break-all">{impersonatedEmail.email || impersonatedEmail}</p>
                                    <button onClick={() => { setImpersonatedEmail(null); setShowDebugModal(false); navigate('/'); }} className="w-full py-1.5 bg-amber-600 text-white text-xs font-bold rounded hover:bg-amber-700">
                                      Stop Debugging
                                    </button>
                                  </div>
                                ) : (
                                  <>
                                    <div className="flex flex-col gap-1 mb-1">
                                      <label className="text-[10px] font-bold text-slate-500 uppercase">Simulate Time (Optional)</label>
                                      <div className="flex gap-2">
                                        <input
                                          type="datetime-local"
                                          value={debugTime || ''}
                                          onChange={e => setDebugTime(e.target.value)}
                                          className="w-full text-xs p-2 border border-slate-300 rounded outline-none focus:border-amber-500"
                                        />
                                        {debugTime && (
                                          <button onClick={() => setDebugTime(null)} className="px-3 bg-slate-200 text-slate-600 rounded hover:bg-slate-300 text-xs font-bold transition-colors">
                                            Clear
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                    <input type="text" placeholder="Search student name or class..." value={debugSearch} onChange={e => setDebugSearch(e.target.value)} className="w-full text-xs p-2 border border-slate-300 rounded outline-none focus:border-amber-500" />
                                    <div className="overflow-y-auto flex-1 border border-slate-100 rounded">
                                      {Object.entries(debugGroups).map(([groupName, students]) => {
                                        const filteredStudents = students.filter(s => (s.englishName + s.className + s.email).toLowerCase().includes(debugSearch.toLowerCase()));
                                        if (filteredStudents.length === 0) return null;

                                        const isExpanded = expandedDebugGroups[groupName] || debugSearch;

                                        return (
                                          <div key={groupName} className="border-b border-slate-100 last:border-0">
                                            <button onClick={() => setExpandedDebugGroups(prev => ({ ...prev, [groupName]: !prev[groupName] }))} className="w-full text-left p-2 text-xs font-bold bg-slate-50 hover:bg-slate-100 flex justify-between items-center text-slate-700">
                                              {groupName} ({filteredStudents.length})
                                              <ChevronDown size={14} className={`transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                                            </button>
                                            {isExpanded && (
                                              <div className="flex flex-col">
                                                {filteredStudents.map(s => (
                                                  <button key={s.email} onClick={() => { setImpersonatedEmail(s); setShowDebugModal(false); navigate('/dashboard'); }} className="w-full text-left p-2 pl-4 text-xs hover:bg-amber-50 border-t border-slate-50">
                                                    <div className="font-bold text-slate-700">{s.englishName}</div>
                                                    <div className="text-slate-500 text-[10px]">{s.email}</div>
                                                  </button>
                                                ))}
                                              </div>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                        {/* Admin Logs Button & Dropdown */}
                        <div className="relative">
                          <button onClick={() => { setShowAdminLogs(!showAdminLogs); setShowUsersModal(false); }} className={`relative p-1.5 rounded-md transition-colors ${showAdminLogs ? 'text-red-600 bg-red-50' : 'text-slate-400 hover:text-red-600 hover:bg-red-50'}`} title="Super Admin Logs">
                            <Bell size={18} />
                            {unreadAdminLogs > 0 && (
                              <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-[10px] font-bold text-white ring-2 ring-white">
                                {unreadAdminLogs}
                              </span>
                            )}
                          </button>

                          {showAdminLogs && (
                            <div className="absolute right-0 mt-2 bg-white rounded-xl shadow-2xl border border-slate-200 w-96 max-h-[60vh] flex flex-col z-[100]">
                              <div className="flex justify-between items-center p-3 border-b border-slate-200 bg-slate-50 rounded-t-xl">
                                <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                                  <Bell size={16} className="text-red-600" />
                                  Super Admin Logs — recent activity &amp; open question reports
                                </h2>
                                <button onClick={() => setShowAdminLogs(false)} className="text-slate-400 hover:text-slate-600"><X size={16} /></button>
                              </div>
                              <div className="p-3 overflow-y-auto flex-1">
                                {loadingAdminLogs ? (
                                  <div className="flex justify-center py-8"><Loader2 className="animate-spin text-red-600" /></div>
                                ) : (
                                  <div className="flex flex-col gap-3">
                                    {adminLogs.length === 0 && <div className="text-center text-slate-500 py-4 text-xs">No recent logs.</div>}
                                    {adminLogs.map((log) => {
                                      const isAlert =
                                        log.type === 'SMTP_ERROR' ||
                                        log.type === 'SUSPICIOUS_DOWNLOAD' ||
                                        log.type === 'USER_REPORT' ||
                                        log.type === 'KNOWLEDGE_REPORT';
                                      const isSuccess =
                                        log.type === 'SMTP_SUCCESS' ||
                                        log.type === 'EMAIL_SUCCESS' ||
                                        log.type === 'SYSTEM_SUCCESS' ||
                                        log.type === 'KNOWLEDGE_BANK_EDIT';

                                      let bgClass = 'bg-blue-50 border-blue-100';
                                      let textClass = 'text-blue-800';
                                      let titleClass = 'text-blue-700';

                                      if (isAlert) {
                                        bgClass = 'bg-red-50 border-red-100';
                                        textClass = 'text-red-800';
                                        titleClass = 'text-red-700';
                                      } else if (isSuccess) {
                                        bgClass = 'bg-green-50 border-green-100';
                                        textClass = 'text-green-800';
                                        titleClass = 'text-green-700';
                                      }

                                      return (
                                        <div
                                          key={log.id}
                                          onClick={() => {
                                            if (
                                              log.type === 'KNOWLEDGE_REPORT' &&
                                              log.knowledgeReportId
                                            ) {
                                              setShowAdminLogs(false);
                                              setImpersonatedEmail(null);

                                              navigate(
                                                `/knowledge-test?ktReport=${encodeURIComponent(
                                                  log.knowledgeReportId
                                                )}`
                                              );
                                              return;
                                            }

                                            if (
                                              log.type === 'KNOWLEDGE_BANK_EDIT'
                                            ) {
                                              setShowAdminLogs(false);
                                              setImpersonatedEmail(null);

                                              navigate(
                                                `/knowledge-test?ktAudit=${encodeURIComponent(
                                                  log.id
                                                )}`
                                              );
                                              return;
                                            }

                                            if (log.viewId) {
                                              setShowAdminLogs(false);
                                              window.location.href =
                                                `/?viewId=${encodeURIComponent(
                                                  log.viewId
                                                )}`;
                                            }
                                          }}
                                          className={`border rounded-lg p-3 text-xs ${
                                            log.viewId ||
                                            log.knowledgeReportId ||
                                            log.type === 'KNOWLEDGE_BANK_EDIT'
                                              ? 'cursor-pointer hover:shadow-md transition-shadow'
                                              : ''
                                          } ${bgClass}`}
                                        >
                                          <div className="flex justify-between items-start mb-1">
                                            <span className={`font-bold ${titleClass}`}>{log.type.replace('_', ' ')}</span>
                                            <span className="text-slate-500">{new Date(log.timestamp).toLocaleString('en-GB')}</span>
                                          </div>
                                          <p dangerouslySetInnerHTML={{ __html: log.message }} className={textClass}></p>
                                          {(
                                            log.viewId ||
                                            log.knowledgeReportId ||
                                            log.type === 'KNOWLEDGE_BANK_EDIT'
                                          ) && (
                                            <div className={`mt-2 font-bold text-[10px] uppercase ${titleClass}`}>
                                              {log.knowledgeReportId
                                                ? 'Click to edit the reported question →'
                                                : log.type === 'KNOWLEDGE_BANK_EDIT'
                                                  ? 'Click to proofread bank changes →'
                                                  : 'Click to view document →'}
                                            </div>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* User Logs Button & Dropdown */}
                        <div className="relative">
                          <button onClick={() => { setShowUsersModal(!showUsersModal); setShowAdminLogs(false); }} className={`p-1.5 rounded-md transition-colors ${showUsersModal ? 'text-blue-600 bg-blue-50' : 'text-slate-400 hover:text-blue-600 hover:bg-blue-50'}`} title="View User Records">
                            <Users size={18} />
                          </button>

                          {showUsersModal && (
                            <div className="absolute right-0 mt-2 bg-white rounded-xl shadow-2xl border border-slate-200 w-96 max-h-[60vh] flex flex-col z-[100]">
                              <div className="flex justify-between items-center p-3 border-b border-slate-200 bg-slate-50 rounded-t-xl">
                                <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                                  <Users size={16} className="text-blue-600" /> Login Records (Last 3 Days)
                                </h2>
                                <button onClick={() => setShowUsersModal(false)} className="text-slate-400 hover:text-slate-600"><X size={16} /></button>
                              </div>
                              <div className="p-3 overflow-y-auto flex-1">
                                {loadingUsers ? (
                                  <div className="flex justify-center py-8"><Loader2 className="animate-spin text-blue-600" /></div>
                                ) : (
                                  <table className="w-full text-left text-xs">
                                    <thead className="text-slate-500">
                                      <tr><th className="pb-2 font-medium">Time</th><th className="pb-2 font-medium">User</th></tr>
                                    </thead>
                                    <tbody>
                                      {systemUsers.length === 0 && <tr><td colSpan="2" className="py-4 text-center text-slate-500">No recent records.</td></tr>}
                                      {systemUsers.map((u, i) => (
                                        <tr key={i} className="border-t border-slate-100">
                                          <td className="py-2 text-slate-400 whitespace-nowrap pr-2">{u.timestamp}</td>
                                          <td className="py-2">
                                            <div className="text-slate-700 font-medium truncate w-40" title={u.email}>
                                              {u.studentName ? <span className="text-blue-600">{u.studentName}</span> : u.email}
                                            </div>
                                            <div className="text-slate-500 text-[10px] mt-0.5 capitalize">
                                              {u.action} {u.action === 'Login' && !u.studentName ? `(${u.role.replace('_', ' ')})` : ''}
                                            </div>
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                    <div className="site-account-name text-right hidden sm:block">
                      <div className="text-sm font-bold text-slate-700">{user.displayName || user.email.split('@')[0]}</div>
                      <div className="text-xs text-slate-500 capitalize">{user.role ? user.role.replace('_', ' ') : 'Unauthorized'}</div>
                    </div>
                    <button
                      type="button"
                      onClick={logout}
                      title={t("Sign Out")}
                      aria-label={t("Sign Out")}
                      className="site-signout shrink-0 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white p-2 text-sm font-medium text-slate-500 hover:bg-red-50 hover:text-red-600 transition-colors"
                    >
                      <LogOut size={18} aria-hidden="true" />

                      {!isPhoneLayout && (
                        <span>{t("Sign Out")}</span>
                      )}
                    </button>
                  </div>
                ) : (
                  <button onClick={loginWithGoogle} className="flex items-center gap-2 bg-white border border-slate-300 text-slate-700 px-4 py-1.5 rounded-lg text-sm font-bold hover:bg-slate-50 transition-colors shadow-sm">
                    {t("Sign in")}
                  </button>
                )}
              </div>
            </div>

            <SiteNavigation
              isAdmin={Boolean(user?.isAdmin)}
              isPhoneLayout={isPhoneLayout}
            />
          </div>
        </div>
      )}

      <KnowledgeResolutionNotice
        enabled={Boolean(
          realUser?.isAuthorized &&
          !user?.isImpersonating &&
          user?.email === realUser?.email
        )}
        accountKey={realUser?.uid || ''}
        language={language}
        onOpen={reportId => navigate(
          `/knowledge-test?ktResolved=${encodeURIComponent(reportId)}`
        )}
      />

      <div
        key={JSON.stringify([
          realUser?.email || '',
          user?.email || '',
          user?.role || '',
          Boolean(impersonatedEmail)
        ])}
        className="flex-1 flex flex-col min-w-0 min-h-0"
        style={isMarks ? { overflow: 'hidden' } : undefined}
      >
        <React.Suspense
          fallback={
            <div
              role="status"
              className="flex min-h-[40vh] items-center justify-center"
            >
              <Loader2
                size={32}
                className="animate-spin text-blue-600"
              />
            </div>
          }
        >
          {children}
        </React.Suspense>
      </div>
    </div>
  );
};

// ==========================================
// 4. APP INITIALIZATION
// ==========================================
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <PublicGameBoundary>
        <AuthProvider>
          <LanguageProvider>
            <Layout>
            <Routes>
              <Route path="/" element={<App />} />
              <Route path="/archive-pdf" element={<VersionPdfPage />} />
              <Route path="/trend" element={<DseTrend />} />
              <Route path="/pdf" element={
                <ProtectedAdminRoute>
                  <PdfTool />
                </ProtectedAdminRoute>
              } />
              <Route path="/record" element={
                <ProtectedAdminRoute>
                  <Record />
                </ProtectedAdminRoute>
              } />
              {/* PROTECTED ROUTE FOR MARKS (ADMIN ONLY) */}
              <Route path="/marks" element={
                <ProtectedAdminRoute>
                  <div className="flex flex-col flex-1 min-h-0 min-w-0 overflow-hidden">
                    <details
                      className="page-bleed shrink-0 border-b border-slate-200 bg-white"
                      style={{
                        maxHeight: '30%',
                        overflow: 'auto',
                        overscrollBehavior: 'contain'
                      }}
                    >
                      <summary className="cursor-pointer py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50">
                        Archive version assignments — expand to manage
                      </summary>

                      <ArchiveVersionAssignments />
                    </details>

                    <Marks />
                  </div>
                </ProtectedAdminRoute>
              } />
              <Route path="/lottery" element={
                <ProtectedAdminRoute>
                  <LotteryMachine />
                </ProtectedAdminRoute>
              } />
<Route path="/timetable" element={
                <ProtectedAdminRoute>
                  <Timetable />
                </ProtectedAdminRoute>
              } />

              <Route path="/marking-scheme" element={
                <ProtectedAdminRoute>
                  <MarkingSchemeGenerator />
                </ProtectedAdminRoute>
              } />

              <Route path="/designated-assessments" element={
                <ProtectedAdminRoute>
                  <DesignatedAssessments />
                </ProtectedAdminRoute>
              } />
              <Route path="/dashboard" element={<StudentDashboard />} />
              <Route path="/list" element={<List />} />
              <Route path="/knowledge-test" element={<KnowledgeTest />} />
              <Route path="/trial-home/briefing" element={
                <SuperAdminTrialRoute>
                  <BriefingRoom />
                </SuperAdminTrialRoute>
              } />
              <Route path="/trial-home/login" element={
                <SuperAdminTrialRoute>
                  <LoginTrial />
                </SuperAdminTrialRoute>
              } />
              <Route path="/trial-home/simulations" element={
                <SuperAdminTrialRoute>
                  <SimulationRoom />
                </SuperAdminTrialRoute>
              } />
              <Route path="/trial-home/search" element={
                <SuperAdminTrialRoute>
                  <ArchiveSearchRoom />
                </SuperAdminTrialRoute>
              } />
              <Route path="/trial-home/record" element={
                <SuperAdminTrialRoute>
                  <ServiceRecordRoom />
                </SuperAdminTrialRoute>
              } />
              <Route path="/trial-home/notes" element={
                <SuperAdminTrialRoute>
                  <FieldNotesRoom />
                </SuperAdminTrialRoute>
              } />
              <Route path="/trial-home/intel" element={
                <SuperAdminTrialRoute>
                  <IntelligenceRoom />
                </SuperAdminTrialRoute>
              } />
              <Route path="/trial-home" element={
                <SuperAdminTrialRoute>
                  <TrialHome />
                </SuperAdminTrialRoute>
              } />
              <Route path="/exercises" element={<Exercises />} />
              <Route path="/exercise/:exerciseId/:studentEmail?" element={<ExerciseRunner />} />
            </Routes>
            </Layout>
          </LanguageProvider>
        </AuthProvider>
      </PublicGameBoundary>
    </BrowserRouter>
  </React.StrictMode>,
);