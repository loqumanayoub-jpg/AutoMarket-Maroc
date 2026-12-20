document.addEventListener('DOMContentLoaded', async () => {
    const isLoginPage = window.location.pathname.toLowerCase().endsWith('login.html');
    if (isLoginPage) return;

    let isRedirecting = false;
    let sessionExpiryTimer = null;
    const SESSION_CLOCK_SKEW_MS = 60 * 1000;
    window.__dashboardAuthRedirectReason = null;

    const redirectToLogin = (reason) => {
        if (isRedirecting) return;
        isRedirecting = true;
        window.__dashboardAuthRedirectReason = reason;

        const loginUrl = new URL('login.html', window.location.href);
        if (reason && reason !== 'logout') {
            loginUrl.searchParams.set('auth', reason);
        }
        window.location.replace(`${loginUrl.pathname}${loginUrl.search}`);
    };

    const isSessionExpired = (session) => (
        Number.isFinite(Number(session?.expires_at))
        && Number(session.expires_at) * 1000 <= Date.now() - SESSION_CLOCK_SKEW_MS
    );

    const scheduleSessionExpiry = (session) => {
        if (sessionExpiryTimer) clearTimeout(sessionExpiryTimer);
        if (!Number.isFinite(Number(session?.expires_at))) return;

        const expiresAt = Number(session.expires_at) * 1000 + SESSION_CLOCK_SKEW_MS;
        const delay = expiresAt - Date.now();
        if (delay <= 0) {
            redirectToLogin('session-expired');
            return;
        }

        sessionExpiryTimer = setTimeout(() => {
            if (expiresAt <= Date.now()) {
                redirectToLogin('session-expired');
            } else {
                scheduleSessionExpiry(session);
            }
        }, Math.min(delay, 2147483647));
    };

    const supabase = window.supabase;
    if (!supabase?.auth
        || typeof supabase.auth.getSession !== 'function'
        || typeof supabase.auth.signOut !== 'function'
        || typeof supabase.auth.onAuthStateChange !== 'function') {
        console.error('Supabase auth is unavailable in auth.js');
        window.__dashboardAuthReady = Promise.resolve(false);
        redirectToLogin('profile-error');
        return;
    }

    supabase.auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_OUT') {
            if (window.__dashboardAuthRedirectReason !== 'logout') {
                redirectToLogin(window.__dashboardAuthRedirectReason || 'session-expired');
            }
            return;
        }

        if (isSessionExpired(session)) {
            redirectToLogin('session-expired');
            return;
        }

        if (session) scheduleSessionExpiry(session);
    });

    const denyAccess = async (reason) => {
        window.__dashboardAuthRedirectReason = reason;
        try {
            const { error } = await supabase.auth.signOut();
            if (error) console.warn('Could not sign out after dashboard authorization failure:', error.message);
        } catch (error) {
            console.error('Sign-out failed after dashboard authorization failure:', error);
        }
        redirectToLogin(reason);
        return false;
    };

    const verifyDashboardAccess = async () => {
        try {
            const { data, error } = await supabase.auth.getSession();
            const session = data?.session;
            if (error) {
                console.warn('Could not verify the dashboard session:', error.message);
                return denyAccess('profile-error');
            }
            if (!session || isSessionExpired(session)) {
                redirectToLogin('session-expired');
                return false;
            }
            scheduleSessionExpiry(session);

            // This client-side check is for UX only; RLS remains the security boundary.
            const { data: profile, error: profileError } = await supabase
                .from('profiles')
                .select('id, role, active, is_site_admin')
                .eq('id', session.user.id)
                .single();

            if (profileError) {
                console.warn('Could not verify the dashboard profile:', profileError.message);
                return denyAccess('profile-error');
            }
            if (!profile
                || profile.role !== 'admin'
                || profile.active !== true
                || profile.is_site_admin !== true) {
                console.warn('Dashboard access denied: active site admin required.');
                return denyAccess('access-denied');
            }

            const userEmailElement = document.getElementById('userEmail');
            if (userEmailElement) userEmailElement.textContent = session.user.email || '';

            const profileNameElement = document.getElementById('profileName');
            if (profileNameElement && session.user.email) {
                profileNameElement.textContent = session.user.email.split('@')[0];
            }
            return true;
        } catch (error) {
            console.error('Dashboard authorization check failed:', error);
            return denyAccess('profile-error');
        }
    };

    window.__dashboardAuthReady = verifyDashboardAccess();
    const hasDashboardAccess = await window.__dashboardAuthReady;
    if (!hasDashboardAccess) return;

    const logoutButton = document.getElementById('logoutBtn');
    if (logoutButton) {
        logoutButton.onclick = async (event) => {
            event.preventDefault();
            event.stopPropagation();
            window.__dashboardAuthRedirectReason = 'logout';
            try {
                const { error } = await supabase.auth.signOut();
                if (error) console.warn('Logout warning:', error.message || error);
            } catch (error) {
                console.error('Logout failed:', error);
            }
            try {
                localStorage.removeItem('admin:lang');
                sessionStorage.clear();
            } catch (error) {
                console.warn('Could not clear dashboard session preferences:', error);
            }
            redirectToLogin('logout');
        };
    }
});

async function logout() {
    if (window.supabase?.auth && typeof window.supabase.auth.signOut === 'function') {
        window.__dashboardAuthRedirectReason = 'logout';
        const { error } = await window.supabase.auth.signOut();
        if (error) {
            console.warn('Logout warning:', error.message || error);
        }
    }
    try {
        localStorage.removeItem('admin:lang');
        sessionStorage.clear();
    } catch (error) {
        console.warn('Could not clear dashboard session preferences:', error);
    }
    window.location.replace('login.html');
}
