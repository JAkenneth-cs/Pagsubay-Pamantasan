import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_INSTITUTION_ID } from './constants';

export type PortalPage =
  | 'home'
  | 'onboard'
  | 'student'
  | 'registrar'
  | 'login'
  | 'dashboard'
  | 'admin';

export interface ParsedRoute {
  pathname: string;
  institutionSlug: string;
  hasExplicitSlug: boolean;
  page: PortalPage;
}

const RESERVED_ROOT_SEGMENTS = new Set([
  'onboard',
  'student',
  'registrar',
  'login',
  'dashboard',
  'admin',
]);

export function parsePathname(pathname: string): ParsedRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const segments = clean.split('/').filter(Boolean);

  if (segments.length === 0) {
    return {
      pathname: '/',
      institutionSlug: DEFAULT_INSTITUTION_ID,
      hasExplicitSlug: false,
      page: 'home',
    };
  }

  const first = segments[0].toLowerCase();

  if (first === 'onboard') {
    return {
      pathname: '/onboard',
      institutionSlug: DEFAULT_INSTITUTION_ID,
      hasExplicitSlug: false,
      page: 'onboard',
    };
  }

  if (first === 'student') {
    return {
      pathname: '/student',
      institutionSlug: DEFAULT_INSTITUTION_ID,
      hasExplicitSlug: false,
      page: 'student',
    };
  }

  if (first === 'registrar' || first === 'admin') {
    return {
      pathname: `/${first}`,
      institutionSlug: DEFAULT_INSTITUTION_ID,
      hasExplicitSlug: false,
      page: 'registrar',
    };
  }

  if (!RESERVED_ROOT_SEGMENTS.has(first)) {
    const slug = first;
    const sub = (segments[1] ?? '').toLowerCase();
    let page: PortalPage = 'dashboard';
    if (sub === 'login') page = 'login';
    else if (sub === 'admin' || sub === 'registrar') page = 'admin';
    else if (sub === 'dashboard' || sub === 'student') page = 'dashboard';

    return {
      pathname: clean,
      institutionSlug: slug,
      hasExplicitSlug: true,
      page,
    };
  }

  return {
    pathname: clean,
    institutionSlug: DEFAULT_INSTITUTION_ID,
    hasExplicitSlug: false,
    page: 'home',
  };
}

export function useAppRoute() {
  const [parsed, setParsed] = useState<ParsedRoute>(() =>
    parsePathname(window.location.pathname)
  );

  useEffect(() => {
    function handlePopState() {
      setParsed(parsePathname(window.location.pathname));
    }
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = useCallback((nextPath: string) => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setParsed(parsePathname(nextPath));
  }, []);

  return { ...parsed, navigate };
}
