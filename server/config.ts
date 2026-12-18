function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name} (see .env.example)`);
  return v;
}

export interface AppConfig {
  sessionSecret: string;
  reportTimezone: string;
  /** Mark the login cookie Secure (on for anything but local http) */
  secureCookies: boolean;
}

export function configFromEnv(): AppConfig {
  const secret = required('SESSION_SECRET');
  if (secret.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters');
  return {
    sessionSecret: secret,
    reportTimezone: process.env.REPORT_TIMEZONE || 'Asia/Phnom_Penh',
    // COOKIE_SECURE=true when people open the site over https (a tunnel or a reverse proxy in front);
    // leave it false for plain http on the office network, or the browser drops the login cookie.
    secureCookies: /^(1|true|yes)$/i.test(process.env.COOKIE_SECURE ?? ''),
  };
}

export { required as requiredEnv };
