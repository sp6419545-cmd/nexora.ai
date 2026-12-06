export interface EmailRegistrationValidationResult {
  valid: boolean;
  name: string;
  email: string;
  password: string;
  error?: string;
}

const SIMPLE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateEmailAddress(rawEmail: string): { valid: boolean; email: string; error?: string } {
  const email = (rawEmail || '').trim().toLowerCase();
  if (!email) {
    return { valid: false, email: '', error: 'Please enter your email address.' };
  }
  if (email.length < 5 || email.length > 120 || !SIMPLE_EMAIL_REGEX.test(email)) {
    return { valid: false, email, error: 'Please enter a valid email address.' };
  }
  return { valid: true, email };
}

export function validatePasswordStrength(password: string): { valid: boolean; error?: string } {
  const raw = typeof password === 'string' ? password : '';
  if (!raw) {
    return { valid: false, error: 'Please enter a password.' };
  }
  if (raw.length < 6) {
    return { valid: false, error: 'Password must be at least 6 characters long.' };
  }
  if (raw.length > 128) {
    return { valid: false, error: 'Password cannot exceed 128 characters.' };
  }
  return { valid: true };
}

export function validateEmailRegistrationInput(input: {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
}): EmailRegistrationValidationResult {
  const name = (input.name || '').trim().replace(/\s+/g, ' ');
  if (name.length < 2) {
    return {
      valid: false,
      name,
      email: (input.email || '').trim().toLowerCase(),
      password: '',
      error: 'Please enter your full name (at least 2 characters).',
    };
  }
  if (name.length > 100) {
    return {
      valid: false,
      name,
      email: (input.email || '').trim().toLowerCase(),
      password: '',
      error: 'Full name cannot exceed 100 characters.',
    };
  }

  const emailCheck = validateEmailAddress(input.email);
  if (!emailCheck.valid) {
    return {
      valid: false,
      name,
      email: emailCheck.email,
      password: '',
      error: emailCheck.error,
    };
  }

  const pwdCheck = validatePasswordStrength(input.password);
  if (!pwdCheck.valid) {
    return {
      valid: false,
      name,
      email: emailCheck.email,
      password: '',
      error: pwdCheck.error,
    };
  }

  if (input.password !== input.confirmPassword) {
    return {
      valid: false,
      name,
      email: emailCheck.email,
      password: '',
      error: 'Passwords do not match. Please re-enter the same password.',
    };
  }

  return {
    valid: true,
    name,
    email: emailCheck.email,
    password: input.password,
  };
}

export function mapFirebaseAuthErrorMessage(error: unknown, fallback = 'Authentication failed. Please try again.'): string {
  const code = typeof (error as any)?.code === 'string' ? (error as any).code : '';
  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Sign-in cancelled: The Google authentication pop-up window was closed before completion.';
    case 'auth/popup-blocked':
      return 'Pop-up blocked: Your browser or WebView blocked the Google sign-in window. You can enable pop-ups or sign in with Email & Password below.';
    case 'auth/cancelled-popup-request':
      return 'A previous sign-in attempt was cancelled. Please try again.';
    case 'auth/network-request-failed':
      return 'Network connectivity error: Please verify your internet connection.';
    case 'auth/unauthorized-domain':
      return 'Firebase Domain Authorization: Add this domain under Firebase Console -> Authentication -> Settings -> Authorized domains.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled in Firebase Console yet. Enable Email/Password under Authentication -> Sign-in method for project gen-lang-client-0249649312.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Switch to Sign In or use Forgot Password.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password is too weak. Please choose at least 6 characters.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect email or password. Please check your credentials or use Forgot Password.';
    case 'auth/too-many-requests':
      return 'Too many failed attempts. Please wait a few minutes before trying again or reset your password.';
    case 'auth/user-disabled':
      return 'This account has been disabled in Firebase Authentication.';
    default: {
      const msg = error instanceof Error ? error.message : String((error as any)?.message || '');
      return msg || fallback;
    }
  }
}
