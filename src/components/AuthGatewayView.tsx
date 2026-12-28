import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CharacterDialogueBanner } from './common/CharacterDialogueBanner';
import { FloatingVoiceCharacter } from './common/FloatingVoiceCharacter';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  FileCheck2,
  ImagePlus,
  KeyRound,
  Lock,
  LogIn,
  MessageCircle,
  RefreshCw,
  Send,
  Smartphone,
  Trash2,
  User,
  UserPlus,
} from 'lucide-react';
import type {
  ConfirmationResult,
  RecaptchaVerifier,
} from 'firebase/auth';
import type {
  CommissionConfig,
  OtpDeliveryMode,
  PlatformUser,
  StoreBusinessType,
  UserRole,
  WalletProvider,
  YemenGovernorate,
} from '../types/platform';
import {
  WALLET_LABELS,
  isValidYemeniMobile,
  normalizeYemeniPhone,
} from '../utils/commissionEngine';
import { getActivePaymentMethods } from '../utils/paymentMethodsEngine';
import { compressImageToDataUrl } from '../utils/imageHelpers';
import { validateDriverRegistrationDocs } from '../utils/catalogBarcode';
import {
  MEDICAL_ROLE_DESCRIPTIONS,
  MEDICAL_ROLE_SHORT_LABELS,
  MEDICAL_ROLES,
  getMedicalDocRequirements,
  isMedicalRole,
  validateMedicalRegistrationDocs,
  type MedicalDocumentKey,
  type MedicalLegalDocuments,
} from '../utils/medicalSubscriptionEngine';
import {
  ALL_PERMISSION_LABELS,
  DEFAULT_ROLE_PERMISSIONS,
  ROLE_CATALOG,
  SECTION_CATALOG,
} from '../utils/roleArchitecture';
import { sanitizePermissionList } from '../utils/roleArchitecture';
import {
  CRAFTSMAN_SPECIALTY_PRESETS,
  DRIVER_VEHICLE_PRESETS,
  MERCHANT_STORE_CATEGORIES,
  MERCHANT_STORE_TYPE_OPTIONS,
  WORKING_HOURS_PRESETS,
  validateRoleRegistrationFields,
} from '../utils/registrationValidation';
import {
  clearSavedLogin,
  loadSavedLogin,
  saveSavedLogin,
} from '../utils/authPersistence';
import {
  getActiveShowcaseSlides,
  mergeSiteContent,
  sanitizeSafeMediaUrl,
} from '../utils/siteContentEngine';
import { ApkDownloadButton } from './PWAInstallButton';
import { GlobalAnnouncementBar, InterfacePromoBanners } from './SiteChromeBanners';
import {
  LocationPickerMap,
  type PickedLocationValue,
} from './maps/LocationPickerMap';

interface AuthGatewayViewProps {
  governorates: YemenGovernorate[];
  config: CommissionConfig;
  embedded?: boolean;
  mapsApiKey?: string;
  onLoginSuccess: (
    user: PlatformUser,
    updatedConfig?: CommissionConfig,
    token?: string
  ) => void;
  onRegisterSuccess: (user: PlatformUser, token?: string) => void;
}

const SHOWCASE_SLIDES = [
  {
    src: '/src/assets/images/hero_yemen_commerce_1794956798825.jpg',
    caption: 'سوق كنز اليمن · المتاجر والخدمات والتوصيل الذكي',
  },
  {
    src: '/src/assets/images/store_mocha_coffee_1794956799801.jpg',
    caption: 'البن اليمني الأصيل والمحامص المختصة مباشرة إلى بابك',
  },
  {
    src: '/src/assets/images/store_sidr_honey_1794956799738.jpg',
    caption: 'مناحل العسل والمنتجات الطبيعية بضمان الجودة والتسليم',
  },
  {
    src: '/src/assets/images/store_tech_craft_1794956799799.jpg',
    caption: 'الخدمات الهندسية وأصحاب المهن الموثوقين في مديريتك',
  },
];

const GENERAL_SIGNUP_ROLES: UserRole[] = [
  'customer',
  'driver',
  'merchant',
  'craftsman',
];

type AuthMode = 'login' | 'register' | 'forgot';

export const AuthGatewayView: React.FC<AuthGatewayViewProps> = ({
  governorates,
  config,
  embedded = false,
  mapsApiKey = '',
  onLoginSuccess,
  onRegisterSuccess,
}) => {
  const siteContent = useMemo(
    () => mergeSiteContent(config.siteContent),
    [config.siteContent]
  );
  const showcaseSlides = useMemo(
    () => getActiveShowcaseSlides(siteContent),
    [siteContent]
  );
  const logoSrc = sanitizeSafeMediaUrl(siteContent.siteLogoUrl, '/icon.svg') || '/icon.svg';

  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [mode, setMode] = useState<AuthMode>('login');
  const [slideIndex, setSlideIndex] = useState(0);
  const [brokenSlides, setBrokenSlides] = useState<Record<number, boolean>>({});

  useEffect(() => {
    setBrokenSlides({});
    setSlideIndex(0);
  }, [showcaseSlides]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Login state (initialized optionally from saved identifier only; never stores passwords)
  const [hasStoredLogin, setHasStoredLogin] = useState(() =>
    Boolean(loadSavedLogin()?.rememberMe)
  );
  const [identifier, setIdentifier] = useState(
    () => loadSavedLogin()?.identifier || ''
  );
  const [loginPassword, setLoginPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(
    () => Boolean(loadSavedLogin()?.rememberMe)
  );
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [showRegPass, setShowRegPass] = useState(false);
  const [showRegConfirmPass, setShowRegConfirmPass] = useState(false);

  // First-run admin bootstrap status
  const [needsAdminBootstrap, setNeedsAdminBootstrap] = useState(false);
  const [adminIdentifierHint, setAdminIdentifierHint] = useState('Abraheemz');
  const [showBootPanel, setShowBootPanel] = useState(false);
  const [bootIdentifier, setBootIdentifier] = useState('Abraheemz');
  const [bootPassword, setBootPassword] = useState('');
  const [bootConfirm, setBootConfirm] = useState('');

  useEffect(() => {
    if (mode !== 'login') return;
    let active = true;
    fetch('/api/auth/bootstrap-status', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            needsAdminBootstrap?: boolean;
            adminIdentifierHint?: string;
          } | null
        ) => {
          if (!active || !data) return;
          if (data.needsAdminBootstrap) {
            setNeedsAdminBootstrap(true);
            setShowBootPanel(true);
            const hint = data.adminIdentifierHint || 'admin.demo';
            setAdminIdentifierHint(hint);
            setBootIdentifier(hint);
          } else {
            setNeedsAdminBootstrap(false);
          }
        }
      )
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [mode]);

  // Feedback state
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Forgot Password state
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [forgotStep, setForgotStep] = useState<'request' | 'reset'>('request');
  const [forgotPhone, setForgotPhone] = useState('');
  const [forgotMaskedPhone, setForgotMaskedPhone] = useState('');
  const [forgotWhatsappUrl, setForgotWhatsappUrl] = useState('');
  const [forgotTelegramUrl, setForgotTelegramUrl] = useState<string | null>(
    null
  );
  const [forgotChallengeId, setForgotChallengeId] = useState('');
  const [forgotDeliveryMode, setForgotDeliveryMode] =
    useState<OtpDeliveryMode>('whatsapp_link');
  const [forgotProviderLabel, setForgotProviderLabel] = useState('');
  const [forgotAutoDispatched, setForgotAutoDispatched] = useState(false);
  const [forgotDispatched, setForgotDispatched] = useState(false);
  const [forgotOtpVerified, setForgotOtpVerified] = useState(false);
  const [forgotOtpInput, setForgotOtpInput] = useState('');
  const [forgotNewPass, setForgotNewPass] = useState('');
  const [forgotConfirmPass, setForgotConfirmPass] = useState('');

  // Register state
  const [role, setRole] = useState<UserRole>('customer');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [governorate, setGovernorate] = useState(
    governorates[0]?.name || 'أمانة العاصمة'
  );
  const [district, setDistrict] = useState(
    governorates[0]?.districts[0] || 'السبعين'
  );
  const [savedAddress, setSavedAddress] = useState('');
  const [pickedLocation, setPickedLocation] = useState<PickedLocationValue>({});
  const [preferredWallet, setPreferredWallet] = useState<WalletProvider>('jaib');
  const [walletNumber, setWalletNumber] = useState('');

  // Merchant state
  const [storeName, setStoreName] = useState('');
  const [storeCategory, setStoreCategory] = useState<string>(
    MERCHANT_STORE_CATEGORIES[0] || 'تجارة عامة'
  );
  const [storeType, setStoreType] = useState<StoreBusinessType>('retail_market');
  const [commercialRegisterNumber, setCommercialRegisterNumber] = useState('');
  const [storeWorkingHours, setStoreWorkingHours] = useState('8:00 ص - 10:00 م');
  const [storeDescription, setStoreDescription] = useState('');
  const [storeDeliveryAvailable, setStoreDeliveryAvailable] = useState(true);

  // Driver state
  const [vehicleType, setVehicleType] = useState<string>(
    DRIVER_VEHICLE_PRESETS[0] || 'دراجة نارية سريعة'
  );
  const [vehicleTypeCustom, setVehicleTypeCustom] = useState('');
  const [nationalIdNumber, setNationalIdNumber] = useState('');
  const [vehiclePlateNumber, setVehiclePlateNumber] = useState('');
  const [drivingLicenseNumber, setDrivingLicenseNumber] = useState('');
  const [vehicleModel, setVehicleModel] = useState('');
  const [nationalIdPhoto, setNationalIdPhoto] = useState('');
  const [vehicleDocsPhoto, setVehicleDocsPhoto] = useState('');
  const [docUploadBusy, setDocUploadBusy] = useState<'id' | 'vehicle' | null>(
    null
  );

  // Craftsman state
  const [craftSpecialty, setCraftSpecialty] = useState<string>(
    CRAFTSMAN_SPECIALTY_PRESETS[0] || 'صيانة كهرباء وطاقة شمسية'
  );
  const [craftSpecialtyCustom, setCraftSpecialtyCustom] = useState('');
  const [workshopName, setWorkshopName] = useState('');
  const [craftExperienceYears, setCraftExperienceYears] = useState('');
  const [craftWarrantyDays, setCraftWarrantyDays] = useState('');
  const [craftWorkingHours, setCraftWorkingHours] = useState('8:00 ص - 10:00 م');
  const [craftEmergencyAvailable, setCraftEmergencyAvailable] = useState(false);
  const [craftBio, setCraftBio] = useState('');

  // Medical state
  const [medicalEntityName, setMedicalEntityName] = useState('');
  const [medicalEntityPhone, setMedicalEntityPhone] = useState('');
  const [medicalSpecialties, setMedicalSpecialties] = useState('');
  const [medicalWorkingHours, setMedicalWorkingHours] = useState('8:00 ص - 10:00 م');
  const [medicalHasEmergency24h, setMedicalHasEmergency24h] = useState(false);
  const [medicalCommercialRegisterNumber, setMedicalCommercialRegisterNumber] = useState('');
  const [medicalTaxNumber, setMedicalTaxNumber] = useState('');
  const [medicalLicenseNumber, setMedicalLicenseNumber] = useState('');
  const [medicalDirectorName, setMedicalDirectorName] = useState('');
  const [medicalLicenseExpiry, setMedicalLicenseExpiry] = useState('');
  const [medicalDocs, setMedicalDocs] = useState<MedicalLegalDocuments>({});
  const [medicalDocBusyKey, setMedicalDocBusyKey] = useState<MedicalDocumentKey | null>(null);

  const [otpRequested, setOtpRequested] = useState(false);
  const [whatsappUrl, setWhatsappUrl] = useState('');
  const [telegramOtpUrl, setTelegramOtpUrl] = useState<string | null>(null);
  const [otpChallengeId, setOtpChallengeId] = useState('');
  const [otpDeliveryMode, setOtpDeliveryMode] =
    useState<OtpDeliveryMode>('whatsapp_link');
  const [otpProviderLabel, setOtpProviderLabel] = useState('');
  const [otpAutoDispatched, setOtpAutoDispatched] = useState(false);
  const [otpDispatched, setOtpDispatched] = useState(false);
  const [otpInput, setOtpInput] = useState('');
  const [otpVerified, setOtpVerified] = useState(false);
  const [checkingOtpStatus, setCheckingOtpStatus] = useState(false);

  // Free Firebase Phone SMS fallback state
  const [fbSmsBusy, setFbSmsBusy] = useState(false);
  const [fbSmsSent, setFbSmsSent] = useState(false);
  const [fbSmsCode, setFbSmsCode] = useState('');
  const [fbConfirmation, setFbConfirmation] =
    useState<ConfirmationResult | null>(null);
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);

  useEffect(() => {
    if (prefersReducedMotion || showcaseSlides.length <= 1) return;
    const timer = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % showcaseSlides.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [prefersReducedMotion, showcaseSlides.length]);

  useEffect(() => {
    return () => {
      try {
        recaptchaVerifierRef.current?.clear();
      } catch {
        // Ignore cleanup errors
      }
      recaptchaVerifierRef.current = null;
    };
  }, []);

  const refreshOtpStatusNow = async (
    targetPhone: string,
    targetMode: 'register' | 'forgot'
  ) => {
    if (!targetPhone) return;
    setCheckingOtpStatus(true);
    try {
      const res = await fetch(
        `/api/otp/status?phone=${encodeURIComponent(targetPhone)}`
      );
      if (!res.ok) return;
      const data = (await res.json()) as {
        exists?: boolean;
        verified?: boolean;
        whatsappMessageDispatched?: boolean;
      };
      if (targetMode === 'register') {
        if (data.whatsappMessageDispatched) setOtpDispatched(true);
        if (data.verified) setOtpVerified(true);
      } else {
        if (data.whatsappMessageDispatched) setForgotDispatched(true);
        if (data.verified) setForgotOtpVerified(true);
      }
    } catch {
      // Ignore transient polling errors
    } finally {
      setCheckingOtpStatus(false);
    }
  };

  // Poll WhatsApp / Telegram verification status while OTP request is active
  useEffect(() => {
    const activePhone =
      mode === 'register' && otpRequested && !otpVerified
        ? phone
        : mode === 'forgot' && forgotStep === 'reset' && !forgotOtpVerified
          ? forgotPhone
          : '';
    if (!activePhone) return;

    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch(
          `/api/otp/status?phone=${encodeURIComponent(activePhone)}`
        );
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          exists?: boolean;
          verified?: boolean;
          whatsappMessageDispatched?: boolean;
        };
        if (cancelled) return;
        if (mode === 'register') {
          if (data.whatsappMessageDispatched) setOtpDispatched(true);
          if (data.verified) setOtpVerified(true);
        } else if (mode === 'forgot') {
          if (data.whatsappMessageDispatched) setForgotDispatched(true);
          if (data.verified) setForgotOtpVerified(true);
        }
      } catch {
        // Ignore transient polling errors
      }
    };
    const interval = window.setInterval(poll, 3000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [
    mode,
    otpRequested,
    otpVerified,
    phone,
    forgotStep,
    forgotOtpVerified,
    forgotPhone,
  ]);

  const availableDistricts = useMemo(() => {
    return (
      governorates.find((g) => g.name === governorate)?.districts || [
        'السبعين',
      ]
    );
  }, [governorates, governorate]);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setErrorMsg('');
    if (next !== 'login') {
      setSuccessMsg('');
    }
    if (next === 'forgot') {
      setForgotStep('request');
      setForgotOtpInput('');
      setForgotNewPass('');
      setForgotConfirmPass('');
      if (identifier.trim() && !forgotIdentifier) {
        setForgotIdentifier(identifier.trim());
      }
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    if (!identifier.trim()) {
      setErrorMsg('يرجى إدخال اسم المستخدم أو رقم الجوال.');
      return;
    }
    if (!loginPassword.trim()) {
      setErrorMsg('يرجى إدخال كلمة المرور.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: identifier.trim(),
          password: loginPassword.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'تعذر تسجيل الدخول.');
      } else {
        if (rememberMe) {
          saveSavedLogin({
            identifier: identifier.trim(),
            rememberMe: true,
          });
          setHasStoredLogin(true);
        } else {
          clearSavedLogin();
          setHasStoredLogin(false);
        }
        onLoginSuccess(data.user, data.config, data.token);
      }
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم لتسجيل الدخول.');
    } finally {
      setLoading(false);
    }
  };

  const handleBootstrapAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    if (bootPassword.trim().length < 8) {
      setErrorMsg('يجب أن تتكون كلمة مرور المدير من 8 أحرف على الأقل.');
      return;
    }
    if (bootPassword.trim() !== bootConfirm.trim()) {
      setErrorMsg('كلمتا المرور غير متطابقتين.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/bootstrap-admin', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: bootIdentifier.trim() || adminIdentifierHint,
          password: bootPassword.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'تعذر إتمام إعداد كلمة مرور المدير الأولية.');
      } else {
        setNeedsAdminBootstrap(false);
        setShowBootPanel(false);
        onLoginSuccess(data.user, data.config, data.token);
      }
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم لإعداد حساب المدير.');
    } finally {
      setLoading(false);
    }
  };

  const handleClearSavedCredentials = () => {
    clearSavedLogin();
    setHasStoredLogin(false);
    setRememberMe(false);
    setIdentifier('');
    setLoginPassword('');
    setSuccessMsg('تم مسح اسم المستخدم المحفوظ من هذا الجهاز.');
  };

  const handleConfirmWhatsappDispatch = async (
    targetPhone: string,
    challengeId: string,
    targetMode: 'register' | 'forgot'
  ) => {
    try {
      const res = await fetch('/api/otp/dispatch-confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: targetPhone, challengeId }),
      });
      if (res.ok) {
        if (targetMode === 'register') {
          setOtpDispatched(true);
        } else {
          setForgotDispatched(true);
        }
      }
    } catch {
      // Keep UI responsive even if confirm call fails transiently
    }
  };

  const handleForgotRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    if (!forgotIdentifier.trim()) {
      setErrorMsg('يرجى إدخال اسم المستخدم أو رقم الجوال المسجل.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/forgot-password/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: forgotIdentifier.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'تعذر إصدار كود استعادة كلمة المرور.');
      } else {
        setForgotPhone(data.phone || '');
        setForgotMaskedPhone(data.maskedPhone || '');
        setForgotWhatsappUrl(data.whatsappUrl || '');
        setForgotTelegramUrl(data.telegramUrl || null);
        setForgotChallengeId(data.challengeId || '');
        setForgotDeliveryMode(
          (data.deliveryMode as OtpDeliveryMode) || 'whatsapp_link'
        );
        setForgotProviderLabel(data.providerLabelAr || '');
        setForgotAutoDispatched(Boolean(data.autoDispatched));
        setForgotDispatched(Boolean(data.autoDispatched));
        setForgotOtpVerified(false);
        setFbSmsSent(false);
        setFbSmsCode('');
        setFbConfirmation(null);
        setForgotStep('reset');
      }
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم لإرسال كود الاستعادة.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!forgotDispatched && !forgotOtpVerified) {
      setErrorMsg(
        'يرجى أولاً إرسال رسالة طلب الاستعادة عبر واتساب لتأكيد هويتك.'
      );
      return;
    }
    if (!forgotOtpVerified && !forgotOtpInput.trim()) {
      setErrorMsg('يرجى إدخال كود التحقق المرسل عبر واتساب أو انتظار التأكيد.');
      return;
    }
    if (forgotNewPass.trim().length < 8) {
      setErrorMsg('يجب أن تتكون كلمة المرور الجديدة من 8 أحرف على الأقل لحماية حسابك.');
      return;
    }
    if (forgotNewPass.trim() !== forgotConfirmPass.trim()) {
      setErrorMsg('كلمتا المرور غير متطابقتين.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/forgot-password/reset', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: forgotIdentifier.trim(),
          otpCode: forgotOtpInput.trim(),
          challengeId: forgotChallengeId || undefined,
          newPassword: forgotNewPass.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'تعذر تحديث كلمة المرور.');
      } else {
        setIdentifier(forgotIdentifier.trim());
        setLoginPassword('');
        setSuccessMsg(
          data.message || 'تم تحديث كلمة المرور بنجاح. يمكنك تسجيل الدخول الآن.'
        );
        setMode('login');
      }
    } catch {
      setErrorMsg('حدث خطأ أثناء حفظ كلمة المرور الجديدة.');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async () => {
    setErrorMsg('');
    if (!name.trim()) {
      setErrorMsg('يرجى كتابة الاسم الكامل أولاً.');
      return;
    }
    if (!isValidYemeniMobile(phone)) {
      setErrorMsg(
        'رقم الجوال اليمني غير صحيح. يجب أن يتكون من 9 أرقام ويبدأ بـ 77 أو 78 أو 73 أو 71 أو 70.'
      );
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/otp/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, name, role }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'تعذر إرسال كود التحقق.');
      } else {
        setOtpRequested(true);
        setOtpVerified(false);
        setOtpInput('');
        setWhatsappUrl(data.whatsappUrl || '');
        setTelegramOtpUrl(data.telegramUrl || null);
        setOtpChallengeId(data.challengeId || '');
        setOtpDeliveryMode(
          (data.deliveryMode as OtpDeliveryMode) || 'whatsapp_link'
        );
        setOtpProviderLabel(data.providerLabelAr || '');
        setOtpAutoDispatched(Boolean(data.autoDispatched));
        setOtpDispatched(Boolean(data.autoDispatched));
        setFbSmsSent(false);
        setFbSmsCode('');
        setFbConfirmation(null);
      }
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم لإصدار كود التحقق.');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestFreeFirebaseSms = async (targetPhone: string) => {
    const normalized = normalizeYemeniPhone(targetPhone);
    if (!isValidYemeniMobile(normalized)) {
      setErrorMsg('يرجى إدخال رقم جوال يمني صحيح أولاً.');
      return;
    }
    setErrorMsg('');
    setFbSmsBusy(true);
    try {
      if (recaptchaVerifierRef.current) {
        try {
          recaptchaVerifierRef.current.clear();
        } catch {
          // Ignore old verifier cleanup
        }
        recaptchaVerifierRef.current = null;
      }
      const [{ RecaptchaVerifier, signInWithPhoneNumber }, { auth, isFirebaseConfigured }] =
        await Promise.all([import('firebase/auth'), import('../firebase')]);
      if (!isFirebaseConfigured || !auth) {
        setErrorMsg(
          'مفتاح Firebase غير مهيأ حالياً لرسائل SMS. يمكنك إتمام التحقق مجاناً عبر واتساب أو تيليجرام.'
        );
        return;
      }
      const verifier = new RecaptchaVerifier(auth, 'kanz-recaptcha-box', {
        size: 'invisible',
      });
      recaptchaVerifierRef.current = verifier;
      const confirmation = await signInWithPhoneNumber(
        auth,
        `+967${normalized}`,
        verifier
      );
      setFbConfirmation(confirmation);
      setFbSmsSent(true);
      setSuccessMsg(`تم إرسال رسالة SMS مجانية إلى +967${normalized}.`);
    } catch (err) {
      const code =
        typeof err === 'object' && err && 'code' in err
          ? String((err as { code?: string }).code || '')
          : '';
      if (
        code.includes('operation-not-allowed') ||
        code.includes('billing-not-enabled') ||
        code.includes('unauthorized-domain') ||
        code.includes('invalid-api-key')
      ) {
        setErrorMsg(
          'خدمة رسائل SMS عبر Firebase غير مهيأة بالكامل (مفتاح API أو النطاق). استخدم التحقق عبر واتساب أو تيليجرام.'
        );
      } else {
        setErrorMsg(
          'تعذر إرسال رسالة SMS الآن. يمكنك إتمام التحقق مجاناً عبر واتساب أو تيليجرام.'
        );
      }
    } finally {
      setFbSmsBusy(false);
    }
  };

  const handleConfirmFreeFirebaseSms = async (
    targetPhone: string,
    purpose: 'register' | 'reset',
    challengeId: string
  ) => {
    if (!fbConfirmation || !fbSmsCode.trim()) {
      setErrorMsg('أدخل كود التحقق المكون من 6 أرقام المرسل في رسالة SMS.');
      return;
    }
    setErrorMsg('');
    setFbSmsBusy(true);
    try {
      const cred = await fbConfirmation.confirm(fbSmsCode.trim());
      const idToken = await cred.user.getIdToken();
      const res = await fetch('/api/otp/firebase-phone-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idToken,
          phone: targetPhone,
          challengeId: challengeId || undefined,
          purpose,
          name,
          role,
        }),
      });
      const data = await res.json();
      const { auth } = await import('../firebase');
      if (auth) {
        await auth.signOut().catch(() => undefined);
      }
      if (!res.ok) {
        setErrorMsg(data.error || 'تعذر التحقق من رمز الهاتف.');
        return;
      }
      if (purpose === 'register') {
        setOtpVerified(true);
        setOtpDispatched(true);
      } else {
        setForgotOtpVerified(true);
        setForgotDispatched(true);
      }
      setFbSmsSent(false);
      setSuccessMsg('تم توثيق رقم جوالك مجاناً عبر رسالة SMS بنجاح ✓');
    } catch {
      setErrorMsg('كود SMS غير صحيح أو منتهي الصلاحية.');
    } finally {
      setFbSmsBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    setErrorMsg('');
    if (!otpInput.trim()) {
      setErrorMsg('أدخل كود التحقق المكون من 6 أرقام الوارد إليك.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone,
          code: otpInput,
          challengeId: otpChallengeId || undefined,
          purpose: 'register',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'فشل التحقق من الكود.');
      } else {
        setOtpVerified(true);
      }
    } catch {
      setErrorMsg('حدث خطأ أثناء التحقق من الكود.');
    } finally {
      setLoading(false);
    }
  };

  const handleDriverPhotoChange = async (
    kind: 'id' | 'vehicle',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setDocUploadBusy(kind);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      if (kind === 'id') {
        setNationalIdPhoto(dataUrl);
      } else {
        setVehicleDocsPhoto(dataUrl);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'تعذر معالجة الصورة المختارة. يرجى اختيار صورة صالحة.'
      );
    } finally {
      setDocUploadBusy(null);
      e.target.value = '';
    }
  };

  const handleMedicalDocUpload = async (
    key: MedicalDocumentKey,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setMedicalDocBusyKey(key);
    try {
      if (file.type === 'application/pdf') {
        if (file.size > 2_500_000) {
          setErrorMsg('حجم ملف PDF يجب ألا يتجاوز 2.5 ميجابايت.');
          return;
        }
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('read_failed'));
          reader.readAsDataURL(file);
        });
        setMedicalDocs((prev) => ({ ...prev, [key]: dataUrl }));
      } else {
        const compressed = await compressImageToDataUrl(file, 1100, 0.78);
        setMedicalDocs((prev) => ({ ...prev, [key]: compressed }));
      }
    } catch {
      setErrorMsg('تعذر تجهيز الوثيقة المرفقة، تأكد من اختيار صورة أو ملف PDF صالح.');
    } finally {
      setMedicalDocBusyKey(null);
      e.target.value = '';
    }
  };

  const handleSubmitRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const resolvedVehicleType =
      vehicleType === '__custom__' ? vehicleTypeCustom.trim() : vehicleType.trim();
    const resolvedCraftSpecialty =
      craftSpecialty === '__custom__'
        ? craftSpecialtyCustom.trim()
        : craftSpecialty.trim();

    if (!regPassword.trim() || regPassword.trim().length < 8) {
      setErrorMsg('يجب أن تتكون كلمة المرور من 8 أحرف على الأقل لحماية حسابك.');
      return;
    }
    const roleFieldsCheck = validateRoleRegistrationFields({
      role,
      name,
      email,
      password: regPassword,
      confirmPassword: regConfirmPassword,
      savedAddress,
      storeName,
      storeCategory,
      nationalIdNumber,
      vehiclePlateNumber,
      craftSpecialty: resolvedCraftSpecialty,
      craftExperienceYears,
      medicalEntityPhone,
      requireTerms: true,
      termsAccepted,
    });
    if (!roleFieldsCheck.valid) {
      setErrorMsg(roleFieldsCheck.error || 'يرجى استكمال الحقول المطلوبة بشكل صحيح.');
      return;
    }
    const docsValidation = validateDriverRegistrationDocs({
      role,
      nationalIdPhoto,
      vehicleDocsPhoto,
    });
    if (!docsValidation.valid) {
      setErrorMsg(
        docsValidation.error ||
          'يرجى إرفاق صورة البطاقة الشخصية وصورة أوراق المركبة لتسجيل السائق.'
      );
      return;
    }
    const medValidation = validateMedicalRegistrationDocs({
      role,
      medicalEntityName,
      medicalLicenseNumber,
      medicalDirectorName,
      medicalDocs,
    });
    if (!medValidation.valid) {
      setErrorMsg(
        medValidation.error ||
          'يرجى استكمال بيانات الترخيص والوثائق القانونية للجهة الطبية.'
      );
      return;
    }
    if (config.requireWhatsappOtp && !otpVerified) {
      setErrorMsg('يرجى إتمام التحقق عبر كود الواتساب أولاً لحماية حسابك.');
      return;
    }
    setLoading(true);
    try {
      const isMed = isMedicalRole(role);
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim() || undefined,
          password: regPassword.trim(),
          name: name.trim(),
          phone,
          email: email.trim() || undefined,
          role,
          governorate,
          district,
          savedAddress: savedAddress.trim() || undefined,
          lat: pickedLocation.lat,
          lng: pickedLocation.lng,
          locationLabel: pickedLocation.locationLabel?.trim() || undefined,
          preferredWallet,
          walletNumber: walletNumber || phone,
          // Merchant
          storeName: role === 'merchant' ? storeName.trim() : undefined,
          storeCategory: role === 'merchant' ? storeCategory : undefined,
          storeType: role === 'merchant' ? storeType : undefined,
          commercialRegisterNumber:
            role === 'merchant'
              ? commercialRegisterNumber.trim() || undefined
              : undefined,
          workingHours:
            role === 'merchant' ? storeWorkingHours.trim() || undefined : undefined,
          storeDescription:
            role === 'merchant' ? storeDescription.trim() || undefined : undefined,
          storeDeliveryAvailable:
            role === 'merchant' ? storeDeliveryAvailable : undefined,
          // Driver
          vehicleType: role === 'driver' ? resolvedVehicleType || 'دراجة نارية سريعة' : undefined,
          vehiclePlateNumber:
            role === 'driver' ? vehiclePlateNumber.trim() || undefined : undefined,
          drivingLicenseNumber:
            role === 'driver' ? drivingLicenseNumber.trim() || undefined : undefined,
          vehicleModel:
            role === 'driver' ? vehicleModel.trim() || undefined : undefined,
          nationalIdNumber:
            role === 'driver' || role === 'craftsman'
              ? nationalIdNumber.trim() || undefined
              : undefined,
          nationalIdPhoto:
            role === 'driver' || (role === 'craftsman' && nationalIdPhoto)
              ? nationalIdPhoto
              : undefined,
          vehicleDocsPhoto: role === 'driver' ? vehicleDocsPhoto : undefined,
          // Craftsman
          craftSpecialty:
            role === 'craftsman' ? resolvedCraftSpecialty : undefined,
          workshopName:
            role === 'craftsman' ? workshopName.trim() || undefined : undefined,
          craftExperienceYears:
            role === 'craftsman' && craftExperienceYears !== ''
              ? Number(craftExperienceYears)
              : undefined,
          craftWarrantyDays:
            role === 'craftsman' && craftWarrantyDays !== ''
              ? Number(craftWarrantyDays)
              : undefined,
          craftWorkingHours:
            role === 'craftsman'
              ? craftWorkingHours.trim() || undefined
              : undefined,
          craftEmergencyAvailable:
            role === 'craftsman' ? craftEmergencyAvailable : undefined,
          craftBio:
            role === 'craftsman' ? craftBio.trim() || undefined : undefined,
          // Medical
          medicalEntityName: isMed ? medicalEntityName.trim() : undefined,
          medicalEntityPhone: isMed ? medicalEntityPhone.trim() || undefined : undefined,
          medicalSpecialties: isMed ? medicalSpecialties.trim() || undefined : undefined,
          medicalWorkingHours: isMed ? medicalWorkingHours.trim() || undefined : undefined,
          medicalHasEmergency24h:
            isMed && role !== 'medical_wholesaler' ? medicalHasEmergency24h : undefined,
          medicalCommercialRegisterNumber: isMed
            ? medicalCommercialRegisterNumber.trim() || undefined
            : undefined,
          medicalTaxNumber: isMed ? medicalTaxNumber.trim() || undefined : undefined,
          medicalLicenseNumber: isMed ? medicalLicenseNumber.trim() : undefined,
          medicalDirectorName: isMed ? medicalDirectorName.trim() : undefined,
          medicalLicenseExpiry: isMed ? medicalLicenseExpiry.trim() || undefined : undefined,
          medicalDocs: isMed ? medicalDocs : undefined,
          otpCode: otpInput,
          challengeId: otpChallengeId || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'تعذر إتمام التسجيل.');
      } else {
        onRegisterSuccess(data.user, data.token);
      }
    } catch {
      setErrorMsg('تعذر إتمام عملية التسجيل.');
    } finally {
      setLoading(false);
    }
  };

  const safeSlideIdx = slideIndex % showcaseSlides.length;
  const activeSlide = showcaseSlides[safeSlideIdx] || showcaseSlides[0] || SHOWCASE_SLIDES[0];

  const renderAnimatedShowcase = (heightClass: string) => (
    <div
      className={`relative w-full ${heightClass} rounded-2xl overflow-hidden border border-white/15 bg-[#1B2126]`}
    >
      {showcaseSlides.map((slide, idx) => {
        const isActive = idx === safeSlideIdx;
        if (brokenSlides[idx]) {
          return isActive ? (
            <div
              key={`${slide.id}-${idx}`}
              className="absolute inset-0 flex items-center justify-center bg-[#1B2126] text-sm text-gray-300"
            >
              {siteContent.siteName}
            </div>
          ) : null;
        }
        return (
          <img
            key={`${slide.id}-${idx}`}
            src={slide.src}
            alt={slide.caption}
            loading={idx === 0 ? 'eager' : 'lazy'}
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() =>
              setBrokenSlides((prev) => ({ ...prev, [idx]: true }))
            }
            className={`absolute inset-0 w-full h-full object-cover transition-[opacity,transform] duration-[1200ms] ease-out motion-reduce:transition-none ${
              isActive
                ? 'opacity-100 scale-100 z-10'
                : 'opacity-0 scale-105 z-0 pointer-events-none'
            }`}
          />
        );
      })}

      <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-4 flex items-end justify-between gap-3">
        <p className="text-xs sm:text-sm font-medium text-white leading-snug">
          {activeSlide.caption}
        </p>
        <div
          className="flex items-center gap-1.5 shrink-0"
          aria-hidden="true"
        >
          {showcaseSlides.map((slide, idx) => (
            <span
              key={`${slide.id}-dot-${idx}`}
              className={`h-1.5 rounded-full transition-all ${
                idx === safeSlideIdx ? 'w-5 bg-[#D69E2E]' : 'w-1.5 bg-white/40'
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <div
      dir="rtl"
      className={
        embedded
          ? 'bg-[#0F1419] text-[#121619] flex flex-col'
          : 'min-h-screen bg-[#0F1419] text-[#121619] flex flex-col'
      }
    >
      {!embedded && (
        <>
          <GlobalAnnouncementBar config={config} />
          <header className="sticky top-0 z-30 bg-[#0F1419]/95 backdrop-blur-md border-b border-white/10">
            <div className="max-w-[1100px] mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-white whitespace-nowrap shrink-0">
                <img
                  src={logoSrc}
                  alt={siteContent.siteName}
                  className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg border border-white/15 shrink-0 object-cover"
                />
                <span className="text-sm sm:text-base font-bold tracking-tight">
                  {siteContent.siteName}
                </span>
              </div>

              <ApkDownloadButton variant="dark" apkUrl={config.apkDownloadUrl} />
            </div>
          </header>
          <div className="max-w-[1100px] w-full mx-auto px-4 sm:px-6 pt-4">
            <CharacterDialogueBanner
              section="auth"
              variant="dark"
              enableLocalFallbackReplies
            />
          </div>
          <FloatingVoiceCharacter sectionOverride="auth" storageKey="kanz_floating_voice_auth_v1" />
        </>
      )}

      <div
        className={
          embedded
            ? 'pt-2 pb-5 sm:pt-2 sm:pb-6 px-3.5 sm:px-6'
            : 'flex-1 flex flex-col justify-center py-6 sm:py-10 px-4 sm:px-6'
        }
      >
        <div
          className={`max-w-[1100px] w-full mx-auto grid grid-cols-1 lg:grid-cols-12 ${
            embedded
              ? mode !== 'login'
                ? 'gap-4 lg:gap-6 items-start'
                : 'gap-4 lg:gap-6 items-start lg:items-center'
              : mode !== 'login'
                ? 'gap-6 lg:gap-8 items-start'
                : 'gap-6 lg:gap-8 items-center'
          }`}
        >
        {/* Column 1: Logo + Animated Image + Auth Interface Banners */}
        <div
          className={`lg:col-span-6 text-white ${embedded ? 'space-y-3' : 'space-y-4'} ${
            mode !== 'login' ? 'lg:sticky lg:top-16' : ''
          }`}
        >
          {/* Brand Logo */}
          <div className={`flex items-center ${embedded ? 'gap-3' : 'gap-3.5'}`}>
            <img
              src={logoSrc}
              alt={`شعار ${siteContent.siteName}`}
              className={`${
                embedded ? 'w-10 h-10 sm:w-12 sm:h-12' : 'w-12 h-12 sm:w-14 sm:h-14'
              } rounded-2xl border border-white/15 shrink-0 object-cover`}
            />
            <div className="min-w-0">
              <h1
                className={`${
                  embedded ? 'text-lg sm:text-2xl' : 'text-2xl sm:text-3xl'
                } font-bold tracking-tight text-white truncate`}
              >
                {siteContent.authHeadline}
              </h1>
              <p className="text-xs sm:text-sm text-gray-300 line-clamp-2">
                {siteContent.authSubtitle}
              </p>
            </div>
          </div>

          {/* Animated Showcase Image (hidden on mobile during register/forgot so form stays above the fold) */}
          <div className={mode !== 'login' ? 'hidden lg:block' : embedded ? 'hidden sm:block' : 'block'}>
            {renderAnimatedShowcase(embedded ? 'h-40 sm:h-48 lg:h-72' : 'h-44 sm:h-64 lg:h-80')}
          </div>

          <div
            className={`${
              mode !== 'login' ? 'hidden lg:flex' : 'flex'
            } flex-wrap items-center justify-center lg:justify-start gap-x-3 gap-y-1 text-[11px] text-emerald-200/90 font-medium`}
          >
            <span>ضمان مالي يحمي حقك</span>
            <span aria-hidden="true" className="text-white/30">·</span>
            <span>حسابات ومنشآت موثّقة</span>
            <span aria-hidden="true" className="text-white/30">·</span>
            <span>تغطية 22 محافظة يمنية</span>
          </div>

          <div className={embedded && mode !== 'login' ? 'hidden lg:block' : 'block'}>
            <InterfacePromoBanners config={config} placement="auth" compact />
          </div>
        </div>

        {/* Column 2: Focused Auth Card (Login / Create Account / Forgot Password ONLY) */}
        <div className="lg:col-span-6 bg-[#F7F6F2] rounded-2xl border border-[#E2DFD7] shadow-2xl overflow-hidden">
          <div className="p-4 sm:p-6 space-y-4 sm:space-y-5">
            {successMsg && (
              <div
                role="status"
                className="p-3 bg-[#0E7C5B]/10 border border-[#0E7C5B]/30 text-[#0B6449] text-xs font-semibold rounded-xl flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs font-medium rounded-xl"
              >
                {errorMsg}
              </div>
            )}

            {/* MODE 1: LOGIN */}
            {mode === 'login' && (
              <div className="space-y-4">
                {needsAdminBootstrap && (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-amber-950">
                          تهيئة التشغيل الأول لحساب المدير العام
                        </div>
                        <p className="text-[11px] text-amber-800 mt-0.5">
                          حساب الإدارة الأولي غير مهيأ بكلمة مرور بعد. عيّن كلمة مرور قوية للدخول لأول مرة.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowBootPanel((v) => !v)}
                        className="px-3 py-1.5 min-h-[36px] text-xs font-semibold bg-[#121619] text-white rounded-lg cursor-pointer"
                      >
                        {showBootPanel ? 'إغلاق التهيئة' : 'تعيين كلمة مرور المدير'}
                      </button>
                    </div>

                    {showBootPanel && (
                      <form
                        onSubmit={handleBootstrapAdminSubmit}
                        className="space-y-2.5 pt-2 border-t border-amber-200"
                      >
                        <div>
                          <label
                            htmlFor="gw-boot-id"
                            className="block text-[11px] font-semibold text-[#121619] mb-1"
                          >
                            اسم مستخدم المدير
                          </label>
                          <input
                            id="gw-boot-id"
                            type="text"
                            required
                            value={bootIdentifier}
                            onChange={(e) => setBootIdentifier(e.target.value)}
                            className="w-full px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label
                              htmlFor="gw-boot-pass"
                              className="block text-[11px] font-semibold text-[#121619] mb-1"
                            >
                              كلمة المرور (8 أحرف+)
                            </label>
                            <input
                              id="gw-boot-pass"
                              type="password"
                              required
                              minLength={8}
                              value={bootPassword}
                              onChange={(e) => setBootPassword(e.target.value)}
                              placeholder="8 أحرف على الأقل"
                              className="w-full px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="gw-boot-confirm"
                              className="block text-[11px] font-semibold text-[#121619] mb-1"
                            >
                              تأكيد كلمة المرور
                            </label>
                            <input
                              id="gw-boot-confirm"
                              type="password"
                              required
                              minLength={8}
                              value={bootConfirm}
                              onChange={(e) => setBootConfirm(e.target.value)}
                              placeholder="أعد الكتابة"
                              className="w-full px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
                            />
                          </div>
                        </div>
                        <button
                          type="submit"
                          disabled={loading}
                          className="w-full py-2.5 min-h-[40px] bg-[#0E7C5B] text-white text-xs font-semibold rounded-lg hover:bg-[#0B6449] cursor-pointer"
                        >
                          {loading ? 'جاري التفعيل...' : 'حفظ ودخول لوحة الإدارة'}
                        </button>
                      </form>
                    )}
                  </div>
                )}

                <form onSubmit={handleLoginSubmit} className="space-y-4">
                  <div>
                    <h2 className="text-xl font-bold text-[#121619]">
                      {siteContent.authLoginTitle}
                    </h2>
                    <p className="text-xs text-[#4B5563] mt-1">
                      {siteContent.authLoginSubtitle}
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="gateway-login-id"
                      className="block text-xs font-semibold text-[#121619] mb-1.5"
                    >
                      اسم المستخدم أو رقم الجوال
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-[#6B7280] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="gateway-login-id"
                        type="text"
                        required
                        autoComplete="username"
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder="أدخل اسم المستخدم أو رقم الجوال"
                        className="w-full pr-10 pl-3.5 py-3 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="gateway-login-pass"
                      className="block text-xs font-semibold text-[#121619] mb-1.5"
                    >
                      كلمة المرور
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#6B7280] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="gateway-login-pass"
                        type={showLoginPass ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="أدخل كلمة المرور"
                        className="w-full pr-10 pl-11 py-3 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPass((v) => !v)}
                        aria-label={
                          showLoginPass ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'
                        }
                        className="absolute left-1 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-[#6B7280] hover:text-[#121619] cursor-pointer"
                      >
                        {showLoginPass ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <label
                      htmlFor="gateway-remember-me"
                      className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[#121619] cursor-pointer min-h-[44px]"
                    >
                      <input
                        id="gateway-remember-me"
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="w-4 h-4 accent-[#0E7C5B] rounded"
                      />
                      <span>حفظ اسم المستخدم / رقم الجوال على هذا الجهاز</span>
                    </label>

                    {hasStoredLogin && (
                      <button
                        type="button"
                        onClick={handleClearSavedCredentials}
                        className="text-xs font-semibold text-red-700 hover:underline min-h-[44px] px-2 cursor-pointer"
                      >
                        مسح الاسم المحفوظ
                      </button>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3 min-h-[48px] bg-[#0E7C5B] text-white text-sm font-semibold rounded-xl hover:bg-[#0B6449] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>{loading ? 'جاري التحقق...' : 'تسجيل الدخول'}</span>
                  </button>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E2DFD7]">
                    <button
                      type="button"
                      onClick={() => switchMode('register')}
                      className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#0E7C5B] hover:underline min-h-[44px] px-2 cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>إنشاء حساب</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#121619] hover:text-[#0E7C5B] hover:underline min-h-[44px] px-2 cursor-pointer"
                    >
                      <KeyRound className="w-4 h-4" />
                      <span>نسيت كلمة المرور</span>
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* MODE 2: CREATE ACCOUNT */}
            {mode === 'register' && (
              <form onSubmit={handleSubmitRegistration} className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-[#121619]">
                      إنشاء حساب
                    </h2>
                    <p className="text-xs text-[#4B5563]">
                      اختر نوع الحساب وأكمل بياناتك للتفعيل
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="text-xs font-semibold text-[#0E7C5B] hover:underline min-h-[44px] px-2 cursor-pointer"
                  >
                    تسجيل الدخول
                  </button>
                </div>

                <div className="space-y-3">
                  <div>
                    <span className="block text-xs font-semibold text-[#121619] mb-2">
                      1. اختر دورك في المنصة (عام أو تجاري أو توصيل)
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {GENERAL_SIGNUP_ROLES.map((rId) => {
                        const rDef = ROLE_CATALOG[rId];
                        return (
                          <button
                            key={rId}
                            type="button"
                            data-testid={`reg-role-${rId}`}
                            onClick={() => setRole(rId)}
                            className={`p-2.5 min-h-[54px] rounded-xl border text-right cursor-pointer transition-colors ${
                              role === rId
                                ? 'bg-[#121619] text-white border-[#121619]'
                                : 'bg-white text-[#121619] border-[#E2DFD7] hover:border-[#0E7C5B]'
                            }`}
                          >
                            <div className="text-xs font-bold">{rDef.shortLabelAr}</div>
                            <div
                              className={`text-[11px] mt-0.5 leading-snug line-clamp-2 ${
                                role === rId ? 'text-gray-300' : 'text-[#4B5563]'
                              }`}
                            >
                              {rDef.workspaceLabelAr}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#0E7C5B]/30 bg-[#0E7C5B]/5 p-2.5 space-y-2">
                    <div className="text-[11px] font-bold text-[#0B6449]">
                      اشتراكات القطاع الطبي والأدوية (تتطلب وثائق قانونية)
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {MEDICAL_ROLES.map((medRole) => (
                        <button
                          key={medRole}
                          type="button"
                          data-testid={`reg-role-${medRole}`}
                          onClick={() => setRole(medRole)}
                          className={`p-2 min-h-[52px] rounded-xl border text-right cursor-pointer transition-colors ${
                            role === medRole
                              ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                              : 'bg-white text-[#121619] border-[#0E7C5B]/25 hover:border-[#0E7C5B]'
                          }`}
                        >
                          <div className="text-xs font-bold leading-snug">
                            {MEDICAL_ROLE_SHORT_LABELS[medRole]}
                          </div>
                          <div
                            className={`text-[10px] mt-0.5 leading-snug line-clamp-2 ${
                              role === medRole ? 'text-emerald-50' : 'text-[#4B5563]'
                            }`}
                          >
                            {MEDICAL_ROLE_DESCRIPTIONS[medRole]}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Interactive Role Blueprint Preview */}
                  {(() => {
                    const activeRoleDef = ROLE_CATALOG[role];
                    const configuredPerms = sanitizePermissionList(
                      config.roleEntryPermissions?.[role]
                    );
                    const entryPerms =
                      configuredPerms.length > 0
                        ? configuredPerms
                        : DEFAULT_ROLE_PERMISSIONS[role];
                    const homeSecObj = SECTION_CATALOG.find(
                      (s) => s.id === activeRoleDef.homeSection
                    );
                    return (
                      <div
                        data-testid="reg-role-blueprint"
                        className="bg-white border border-[#E2DFD7] rounded-xl p-3.5 space-y-2.5 text-right"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2DFD7] pb-2">
                          <div>
                            <div className="text-xs font-bold text-[#121619]">
                              ملخص صلاحيات ومهام: {activeRoleDef.labelAr}
                            </div>
                            <div className="text-[11px] text-[#0E7C5B] font-semibold">
                              البوابة الافتراضية: {activeRoleDef.workspaceLabelAr} (
                              {homeSecObj?.labelAr || activeRoleDef.homeSection})
                            </div>
                          </div>
                          <span className="text-[11px] font-mono-num font-bold text-[#0B6449] bg-[#0E7C5B]/10 border border-[#0E7C5B]/20 px-2 py-0.5 rounded-lg">
                            {entryPerms.length} صلاحية تلقائية
                          </span>
                        </div>

                        <p className="text-[11px] text-[#4B5563] leading-relaxed">
                          {activeRoleDef.descriptionAr}
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                          <div className="bg-[#F7F6F2] rounded-lg p-2.5 space-y-1">
                            <div className="font-bold text-[#121619]">
                              المهام الرئيسية بعد التفعيل:
                            </div>
                            <ul className="space-y-0.5 text-[#374151]">
                              {activeRoleDef.tasksAr.map((task) => (
                                <li key={task} className="flex items-start gap-1">
                                  <span className="text-[#0E7C5B] font-bold">•</span>
                                  <span>{task}</span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div className="bg-[#F7F6F2] rounded-lg p-2.5 space-y-1">
                            <div className="font-bold text-[#121619]">
                              شروط التسجيل والاعتماد:
                            </div>
                            <div className="text-[#0B6449] font-semibold">
                              {activeRoleDef.approvalBadgeAr}
                            </div>
                            <div className="text-[#4B5563] pt-0.5">
                              المطلوب:{' '}
                              {activeRoleDef.requiredDocsSummaryAr.join(' + ')}
                            </div>
                          </div>
                        </div>

                        <div className="text-[10px] text-[#4B5563] leading-relaxed">
                          <span className="font-semibold text-[#121619]">
                            الصلاحيات الممنوحة عند الاشتراك:{' '}
                          </span>
                          {entryPerms
                            .slice(0, 6)
                            .map((p) => ALL_PERMISSION_LABELS[p] || p)
                            .join(' · ')}
                          {entryPerms.length > 6
                            ? ` (+${entryPerms.length - 6} صلاحية أخرى)`
                            : ''}
                        </div>
                      </div>
                    );
                  })()}
                </div>

                <div className="pt-2 border-t border-[#E2DFD7] space-y-4">
                  <div className="text-xs font-bold text-[#121619]">
                    بيانات الحساب الأساسية
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="gw-reg-name"
                        className="block text-xs font-semibold mb-1.5"
                      >
                        {role === 'merchant'
                          ? 'اسم المالك / المدير المسؤول *'
                          : isMedicalRole(role)
                            ? 'اسم مقدم الطلب / المسؤول *'
                            : 'الاسم الكامل *'}
                      </label>
                      <input
                        id="gw-reg-name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder={
                          role === 'merchant'
                            ? 'الاسم الثلاثي للمالك'
                            : 'الاسم الثلاثي الكامل'
                        }
                        className="w-full px-3.5 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="gw-reg-phone"
                        className="block text-xs font-semibold mb-1.5"
                      >
                        رقم الجوال اليمني (واتساب) *
                      </label>
                      <input
                        id="gw-reg-phone"
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => {
                          setPhone(e.target.value);
                          setOtpVerified(false);
                        }}
                        placeholder="77xxxxxxx"
                        className="w-full px-3.5 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="gw-reg-email"
                        className="block text-xs font-semibold mb-1.5"
                      >
                        البريد الإلكتروني (اختياري)
                      </label>
                      <input
                        id="gw-reg-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@example.com"
                        className="w-full px-3.5 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="gw-reg-username"
                        className="block text-xs font-semibold mb-1.5"
                      >
                        اسم المستخدم (اختياري)
                      </label>
                      <input
                        id="gw-reg-username"
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="مثال: ahmed_store"
                        className="w-full px-3.5 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="gw-reg-password"
                        className="block text-xs font-semibold mb-1.5"
                      >
                        كلمة المرور *
                      </label>
                      <div className="relative">
                        <input
                          id="gw-reg-password"
                          type={showRegPass ? 'text' : 'password'}
                          required
                          minLength={8}
                          autoComplete="new-password"
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder="8 أحرف على الأقل"
                          className="w-full pr-3.5 pl-11 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegPass((v) => !v)}
                          aria-label={
                            showRegPass ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'
                          }
                          className="absolute left-1 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-[#6B7280] hover:text-[#121619] cursor-pointer"
                        >
                          {showRegPass ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="gw-reg-confirm-password"
                        className="block text-xs font-semibold mb-1.5"
                      >
                        تأكيد كلمة المرور *
                      </label>
                      <div className="relative">
                        <input
                          id="gw-reg-confirm-password"
                          type={showRegConfirmPass ? 'text' : 'password'}
                          required
                          minLength={8}
                          autoComplete="new-password"
                          value={regConfirmPassword}
                          onChange={(e) => setRegConfirmPassword(e.target.value)}
                          placeholder="أعد كتابة كلمة المرور"
                          className={`w-full pr-3.5 pl-11 py-2.5 min-h-[44px] text-sm bg-white border rounded-xl font-mono-num ${
                            regConfirmPassword && regConfirmPassword !== regPassword
                              ? 'border-red-500'
                              : 'border-[#D1CEC5]'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegConfirmPass((v) => !v)}
                          aria-label={
                            showRegConfirmPass
                              ? 'إخفاء تأكيد كلمة المرور'
                              : 'إظهار تأكيد كلمة المرور'
                          }
                          className="absolute left-1 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-[#6B7280] hover:text-[#121619] cursor-pointer"
                        >
                          {showRegConfirmPass ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                      {regConfirmPassword && regConfirmPassword !== regPassword && (
                        <p className="text-[11px] text-red-700 mt-1">
                          تأكيد كلمة المرور غير مطابق.
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-[#E2DFD7] space-y-4">
                  <div className="text-xs font-bold text-[#121619]">
                    الموقع والمحفظة الإلكترونية
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="gw-reg-gov"
                        className="block text-xs font-semibold mb-1.5"
                      >
                        المحافظة (22 محافظة)
                      </label>
                      <select
                        id="gw-reg-gov"
                        value={governorate}
                        onChange={(e) => {
                          setGovernorate(e.target.value);
                          const firstDist =
                            governorates.find((g) => g.name === e.target.value)
                              ?.districts[0] || '';
                          setDistrict(firstDist);
                        }}
                        className="w-full px-3.5 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl"
                      >
                        {governorates.map((g) => (
                          <option key={g.id} value={g.name}>
                            {g.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="gw-reg-dist"
                        className="block text-xs font-semibold mb-1.5"
                      >
                        المديرية
                      </label>
                      <select
                        id="gw-reg-dist"
                        value={district}
                        onChange={(e) => setDistrict(e.target.value)}
                        className="w-full px-3.5 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl"
                      >
                        {availableDistricts.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="gw-reg-wallet"
                        className="block text-xs font-semibold mb-1.5"
                      >
                        المحفظة الإلكترونية
                      </label>
                      <select
                        id="gw-reg-wallet"
                        value={preferredWallet}
                        onChange={(e) =>
                          setPreferredWallet(e.target.value as WalletProvider)
                        }
                        className="w-full px-3.5 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl"
                      >
                        {getActivePaymentMethods(config.paymentMethods, config).map(
                          (pm) => (
                            <option key={pm.code} value={pm.code}>
                              {pm.nameAr || WALLET_LABELS[pm.code as WalletProvider] || pm.code}
                            </option>
                          )
                        )}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="gw-reg-wallet-num"
                        className="block text-xs font-semibold mb-1.5"
                      >
                        رقم حساب المحفظة
                      </label>
                      <input
                        id="gw-reg-wallet-num"
                        type="text"
                        value={walletNumber}
                        onChange={(e) => setWalletNumber(e.target.value)}
                        placeholder="اختياري (يستخدم رقم الجوال)"
                        className="w-full px-3.5 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                      />
                    </div>
                  </div>
                </div>

                <datalist id="gw-working-hours-presets">
                  {WORKING_HOURS_PRESETS.map((preset) => (
                    <option key={preset} value={preset} />
                  ))}
                </datalist>

                {role === 'merchant' && (
                  <div
                    data-testid="reg-merchant-fields"
                    className="space-y-3.5 pt-4 border-t border-[#E2DFD7] bg-[#F7F6F2]/70 p-3.5 rounded-2xl"
                  >
                    <div>
                      <div className="text-xs font-bold text-[#121619]">
                        بيانات المتجر والنشاط التجاري
                      </div>
                      <p className="text-[11px] text-[#4B5563] mt-0.5">
                        تُستخدم لإنشاء واجهة متجرك تلقائياً في السوق وتسهيل التوثيق والطلبات.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="gw-store-name"
                          className="block text-xs font-semibold mb-1"
                        >
                          اسم المتجر / النشاط التجاري *
                        </label>
                        <input
                          id="gw-store-name"
                          type="text"
                          required
                          value={storeName}
                          onChange={(e) => setStoreName(e.target.value)}
                          placeholder="مثال: مركز سبأ للتجارة والمواد الغذائية"
                          className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="gw-store-category"
                          className="block text-xs font-semibold mb-1"
                        >
                          تصنيف المتجر الرئيسي *
                        </label>
                        <select
                          id="gw-store-category"
                          value={storeCategory}
                          onChange={(e) => setStoreCategory(e.target.value)}
                          className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl"
                        >
                          {MERCHANT_STORE_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor="gw-store-type"
                          className="block text-xs font-semibold mb-1"
                        >
                          طبيعة النشاط
                        </label>
                        <select
                          id="gw-store-type"
                          value={storeType}
                          onChange={(e) =>
                            setStoreType(e.target.value as StoreBusinessType)
                          }
                          className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl"
                        >
                          {MERCHANT_STORE_TYPE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.labelAr}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor="gw-store-comm-reg"
                          className="block text-xs font-semibold mb-1"
                        >
                          رقم السجل التجاري / الرخصة (اختياري)
                        </label>
                        <input
                          id="gw-store-comm-reg"
                          type="text"
                          value={commercialRegisterNumber}
                          onChange={(e) =>
                            setCommercialRegisterNumber(e.target.value)
                          }
                          placeholder="يسرّع توثيق شارة المتجر"
                          className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="gw-store-hours"
                          className="block text-xs font-semibold mb-1"
                        >
                          أوقات العمل اليومية
                        </label>
                        <input
                          id="gw-store-hours"
                          type="text"
                          list="gw-working-hours-presets"
                          value={storeWorkingHours}
                          onChange={(e) => setStoreWorkingHours(e.target.value)}
                          placeholder="مثال: 8:00 ص - 10:00 م"
                          className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl"
                        />
                      </div>
                      <label className="flex items-center gap-2.5 px-3 py-2.5 min-h-[44px] bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold text-[#121619] cursor-pointer self-end">
                        <input
                          type="checkbox"
                          checked={storeDeliveryAvailable}
                          onChange={(e) =>
                            setStoreDeliveryAvailable(e.target.checked)
                          }
                          className="w-4 h-4 accent-[#0E7C5B]"
                        />
                        <span>يوفر خدمة توصيل للطلبات</span>
                      </label>
                    </div>
                    <div>
                      <label
                        htmlFor="gw-store-desc"
                        className="block text-xs font-semibold mb-1"
                      >
                        نبذة مختصرة عن المتجر وأبرز المنتجات (اختياري)
                      </label>
                      <textarea
                        id="gw-store-desc"
                        rows={2}
                        value={storeDescription}
                        onChange={(e) => setStoreDescription(e.target.value)}
                        placeholder="مثال: نوفر أجود المنتجات اليمنية بأسعار الجملة والتجزئة مع توصيل سريع..."
                        className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-xl"
                      />
                    </div>
                  </div>
                )}

                {role === 'driver' && (
                  <div
                    data-testid="reg-driver-fields"
                    className="space-y-4 pt-4 border-t border-[#E2DFD7]"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="gw-reg-vehicle"
                          className="block text-xs font-semibold mb-1"
                        >
                          نوع وسيلة التوصيل *
                        </label>
                        <select
                          id="gw-reg-vehicle"
                          value={vehicleType}
                          onChange={(e) => setVehicleType(e.target.value)}
                          className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl"
                        >
                          {DRIVER_VEHICLE_PRESETS.map((v) => (
                            <option key={v} value={v}>
                              {v}
                            </option>
                          ))}
                          <option value="__custom__">وسيلة أخرى (حددها)</option>
                        </select>
                      </div>
                      {vehicleType === '__custom__' && (
                        <div>
                          <label
                            htmlFor="gw-reg-vehicle-custom"
                            className="block text-xs font-semibold mb-1"
                          >
                            اكتب نوع المركبة *
                          </label>
                          <input
                            id="gw-reg-vehicle-custom"
                            type="text"
                            required
                            value={vehicleTypeCustom}
                            onChange={(e) => setVehicleTypeCustom(e.target.value)}
                            placeholder="مثال: قلاب صغير / عربة نقل"
                            className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl"
                          />
                        </div>
                      )}
                      <div>
                        <label
                          htmlFor="gw-driver-id-num"
                          className="block text-xs font-semibold mb-1"
                        >
                          رقم البطاقة الشخصية *
                        </label>
                        <input
                          id="gw-driver-id-num"
                          type="text"
                          required
                          value={nationalIdNumber}
                          onChange={(e) => setNationalIdNumber(e.target.value)}
                          placeholder="0101xxxxxxx"
                          className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="gw-driver-plate"
                          className="block text-xs font-semibold mb-1"
                        >
                          رقم لوحة المركبة / رمز الدراجة *
                        </label>
                        <input
                          id="gw-driver-plate"
                          type="text"
                          required
                          value={vehiclePlateNumber}
                          onChange={(e) => setVehiclePlateNumber(e.target.value)}
                          placeholder="مثال: صنعاء أ 12345"
                          className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="gw-driver-license"
                          className="block text-xs font-semibold mb-1"
                        >
                          رقم رخصة القيادة (اختياري للدراجات)
                        </label>
                        <input
                          id="gw-driver-license"
                          type="text"
                          value={drivingLicenseNumber}
                          onChange={(e) => setDrivingLicenseNumber(e.target.value)}
                          placeholder="رقم الرخصة إن وجدت"
                          className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="gw-driver-model"
                          className="block text-xs font-semibold mb-1"
                        >
                          الموديل واللون (اختياري)
                        </label>
                        <input
                          id="gw-driver-model"
                          type="text"
                          value={vehicleModel}
                          onChange={(e) => setVehicleModel(e.target.value)}
                          placeholder="مثال: دراجة حمراء 2023"
                          className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl"
                        />
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <div className="text-xs font-bold text-[#121619]">
                          وثائق السائق المطلوبة (إلزامي للتفعيل)
                        </div>
                        <p className="text-[11px] text-[#4B5563]">
                          أرفق صوراً واضحة ليتم اعتماد حسابك ومطابقتها من لوحة الإدارة
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {/* National ID Photo */}
                        <div className="bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl p-3 space-y-2">
                          <div className="text-xs font-semibold text-[#121619]">
                            صورة البطاقة الشخصية *
                          </div>
                          {nationalIdPhoto ? (
                            <div className="space-y-2">
                              <img
                                src={nationalIdPhoto}
                                alt="معاينة صورة البطاقة الشخصية"
                                referrerPolicy="no-referrer"
                                className="w-full h-24 object-cover rounded-lg border border-[#D1CEC5]"
                              />
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0E7C5B]">
                                  <FileCheck2 className="w-3.5 h-3.5" />
                                  تم الإرفاق
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setNationalIdPhoto('')}
                                  aria-label="إزالة صورة البطاقة الشخصية"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] text-[11px] font-semibold text-red-700 bg-white border border-red-200 rounded-lg cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  إزالة
                                </button>
                              </div>
                            </div>
                          ) : (
                            <label
                              htmlFor="gw-driver-id-photo"
                              className="flex items-center justify-center gap-2 w-full min-h-[44px] px-3 py-2 bg-white border border-dashed border-[#0E7C5B] text-[#0E7C5B] text-xs font-semibold rounded-lg cursor-pointer hover:bg-[#0E7C5B]/5"
                            >
                              <ImagePlus className="w-4 h-4 shrink-0" />
                              <span>
                                {docUploadBusy === 'id'
                                  ? 'جاري تجهيز الصورة...'
                                  : 'رفع / تصوير البطاقة الشخصية'}
                              </span>
                            </label>
                          )}
                          <input
                            id="gw-driver-id-photo"
                            type="file"
                            accept="image/*"
                            capture="environment"
                            onChange={(e) => handleDriverPhotoChange('id', e)}
                            className="sr-only"
                          />
                        </div>

                        {/* Vehicle Docs Photo */}
                        <div className="bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl p-3 space-y-2">
                          <div className="text-xs font-semibold text-[#121619]">
                            صورة أوراق المركبة *
                          </div>
                          {vehicleDocsPhoto ? (
                            <div className="space-y-2">
                              <img
                                src={vehicleDocsPhoto}
                                alt="معاينة صورة أوراق المركبة"
                                referrerPolicy="no-referrer"
                                className="w-full h-24 object-cover rounded-lg border border-[#D1CEC5]"
                              />
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0E7C5B]">
                                  <FileCheck2 className="w-3.5 h-3.5" />
                                  تم الإرفاق
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setVehicleDocsPhoto('')}
                                  aria-label="إزالة صورة أوراق المركبة"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] text-[11px] font-semibold text-red-700 bg-white border border-red-200 rounded-lg cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  إزالة
                                </button>
                              </div>
                            </div>
                          ) : (
                            <label
                              htmlFor="gw-driver-vehicle-photo"
                              className="flex items-center justify-center gap-2 w-full min-h-[44px] px-3 py-2 bg-white border border-dashed border-[#0E7C5B] text-[#0E7C5B] text-xs font-semibold rounded-lg cursor-pointer hover:bg-[#0E7C5B]/5"
                            >
                              <ImagePlus className="w-4 h-4 shrink-0" />
                              <span>
                                {docUploadBusy === 'vehicle'
                                  ? 'جاري تجهيز الصورة...'
                                  : 'رفع / تصوير أوراق المركبة'}
                              </span>
                            </label>
                          )}
                          <input
                            id="gw-driver-vehicle-photo"
                            type="file"
                            accept="image/*"
                            capture="environment"
                            onChange={(e) =>
                              handleDriverPhotoChange('vehicle', e)
                            }
                            className="sr-only"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {isMedicalRole(role) && (
                  <div className="pt-3 border-t border-[#0E7C5B]/25 space-y-3.5 bg-[#0E7C5B]/5 p-3.5 rounded-2xl">
                    <div>
                      <div className="text-xs font-bold text-[#0B6449]">
                        بيانات الاشتراك والوثائق القانونية ({MEDICAL_ROLE_SHORT_LABELS[role]})
                      </div>
                      <p className="text-[11px] text-[#374151] mt-0.5">
                        يتم مراجعة الوثائق الرسمية من الإدارة قبل تفعيل البوابة والظهور في السوق العام.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="gw-med-entity-name"
                          className="block text-xs font-semibold mb-1"
                        >
                          الاسم الرسمي للمنشأة / الشركة *
                        </label>
                        <input
                          id="gw-med-entity-name"
                          type="text"
                          required
                          value={medicalEntityName}
                          onChange={(e) => setMedicalEntityName(e.target.value)}
                          placeholder="مثال: مستشفى الأمل التخصصي"
                          className="w-full px-3 py-2 min-h-[42px] text-xs bg-white border border-[#D1CEC5] rounded-xl"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="gw-med-license-num"
                          className="block text-xs font-semibold mb-1"
                        >
                          رقم الترخيص الرسمي *
                        </label>
                        <input
                          id="gw-med-license-num"
                          type="text"
                          required
                          value={medicalLicenseNumber}
                          onChange={(e) => setMedicalLicenseNumber(e.target.value)}
                          placeholder="رقم ترخيص الوزارة / الهيئة"
                          className="w-full px-3 py-2 min-h-[42px] text-xs bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="gw-med-director"
                          className="block text-xs font-semibold mb-1"
                        >
                          المدير الطبي / الصيدلي المسؤول *
                        </label>
                        <input
                          id="gw-med-director"
                          type="text"
                          required
                          value={medicalDirectorName}
                          onChange={(e) => setMedicalDirectorName(e.target.value)}
                          placeholder="الاسم الثلاثي"
                          className="w-full px-3 py-2 min-h-[42px] text-xs bg-white border border-[#D1CEC5] rounded-xl"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="gw-med-expiry"
                          className="block text-xs font-semibold mb-1"
                        >
                          تاريخ انتهاء الترخيص (اختياري)
                        </label>
                        <input
                          id="gw-med-expiry"
                          type="date"
                          value={medicalLicenseExpiry}
                          onChange={(e) => setMedicalLicenseExpiry(e.target.value)}
                          className="w-full px-3 py-2 min-h-[42px] text-xs bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="gw-med-phone"
                          className="block text-xs font-semibold mb-1"
                        >
                          هاتف المنشأة / الطوارئ (منفصل عن جوالك)
                        </label>
                        <input
                          id="gw-med-phone"
                          type="tel"
                          value={medicalEntityPhone}
                          onChange={(e) => setMedicalEntityPhone(e.target.value)}
                          placeholder="01xxxxxx أو 77xxxxxxx"
                          className="w-full px-3 py-2 min-h-[42px] text-xs bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="gw-med-comm-reg"
                          className="block text-xs font-semibold mb-1"
                        >
                          رقم السجل التجاري
                        </label>
                        <input
                          id="gw-med-comm-reg"
                          type="text"
                          value={medicalCommercialRegisterNumber}
                          onChange={(e) =>
                            setMedicalCommercialRegisterNumber(e.target.value)
                          }
                          placeholder="رقم السجل التجاري للمنشأة"
                          className="w-full px-3 py-2 min-h-[42px] text-xs bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="gw-med-tax"
                          className="block text-xs font-semibold mb-1"
                        >
                          الرقم الضريبي (اختياري)
                        </label>
                        <input
                          id="gw-med-tax"
                          type="text"
                          value={medicalTaxNumber}
                          onChange={(e) => setMedicalTaxNumber(e.target.value)}
                          placeholder="للفواتير الرسمية والتوريد"
                          className="w-full px-3 py-2 min-h-[42px] text-xs bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="gw-med-hours"
                          className="block text-xs font-semibold mb-1"
                        >
                          أوقات الدوام الرسمية
                        </label>
                        <input
                          id="gw-med-hours"
                          type="text"
                          list="gw-working-hours-presets"
                          value={medicalWorkingHours}
                          onChange={(e) => setMedicalWorkingHours(e.target.value)}
                          placeholder="مثال: 24 ساعة (يومياً)"
                          className="w-full px-3 py-2 min-h-[42px] text-xs bg-white border border-[#D1CEC5] rounded-xl"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label
                          htmlFor="gw-med-specialties"
                          className="block text-xs font-semibold mb-1"
                        >
                          {role === 'medical_wholesaler'
                            ? 'أصناف الجملة الدوائية والمستلزمات (افصل بفاصلة)'
                            : 'التخصصات والأقسام المتاحة (افصل بفاصلة)'}
                        </label>
                        <input
                          id="gw-med-specialties"
                          type="text"
                          value={medicalSpecialties}
                          onChange={(e) => setMedicalSpecialties(e.target.value)}
                          placeholder={
                            role === 'medical_wholesaler'
                              ? 'مثال: أدوية مزمنة، مضادات حيوية، مستلزمات جراحية'
                              : role === 'pharmacy'
                                ? 'مثال: صرف وصفات، أجهزة قياس، مستحضرات عناية'
                                : 'مثال: طوارئ، باطنية، أطفال، أسنان، مختبرات'
                          }
                          className="w-full px-3 py-2 min-h-[42px] text-xs bg-white border border-[#D1CEC5] rounded-xl"
                        />
                      </div>
                      {role !== 'medical_wholesaler' && (
                        <label className="sm:col-span-2 flex items-center gap-2.5 px-3 py-2.5 min-h-[42px] bg-white border border-[#0E7C5B]/30 rounded-xl text-xs font-semibold text-[#0B6449] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={medicalHasEmergency24h}
                            onChange={(e) =>
                              setMedicalHasEmergency24h(e.target.checked)
                            }
                            className="w-4 h-4 accent-[#0E7C5B]"
                          />
                          <span>
                            {role === 'pharmacy'
                              ? 'صيدلية مناوبة (خدمة 24 ساعة)'
                              : 'يتوفر قسم طوارئ وإسعاف على مدار 24 ساعة'}
                          </span>
                        </label>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {getMedicalDocRequirements(role).map((docReq) => {
                        const val = medicalDocs[docReq.key] || '';
                        const isPdf = val.startsWith('data:application/pdf');
                        const busy = medicalDocBusyKey === docReq.key;
                        return (
                          <div
                            key={docReq.key}
                            className="bg-white border border-[#E2DFD7] rounded-xl p-2.5 space-y-1.5"
                          >
                            <div className="text-[11px] font-bold text-[#121619]">
                              {docReq.label} {docReq.required ? '*' : ''}
                            </div>
                            <p className="text-[10px] text-[#6B7280] leading-snug">
                              {docReq.hint}
                            </p>
                            {val ? (
                              <div className="space-y-1.5">
                                {!isPdf ? (
                                  <img
                                    src={val}
                                    alt={docReq.label}
                                    className="w-full h-20 object-cover rounded-lg border border-[#D1CEC5]"
                                  />
                                ) : (
                                  <div className="h-14 rounded-lg bg-[#F7F6F2] border border-[#D1CEC5] flex items-center justify-center text-[11px] font-semibold text-[#0B6449]">
                                    ملف PDF مرفق جاهز للمراجعة
                                  </div>
                                )}
                                <div className="flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#0E7C5B]">
                                    <FileCheck2 className="w-3.5 h-3.5" />
                                    تم الإرفاق
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setMedicalDocs((prev) => ({
                                        ...prev,
                                        [docReq.key]: undefined,
                                      }))
                                    }
                                    className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold text-red-700 bg-white border border-red-200 rounded-lg cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    إزالة
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <label
                                htmlFor={`gw-med-doc-${docReq.key}`}
                                className="flex items-center justify-center gap-1.5 w-full min-h-[40px] px-2.5 py-1.5 bg-[#F7F6F2] border border-dashed border-[#0E7C5B] text-[#0E7C5B] text-[11px] font-semibold rounded-lg cursor-pointer hover:bg-[#0E7C5B]/5"
                              >
                                <ImagePlus className="w-3.5 h-3.5 shrink-0" />
                                <span>{busy ? 'جاري التجهيز...' : 'إرفاق صورة أو PDF'}</span>
                              </label>
                            )}
                            <input
                              id={`gw-med-doc-${docReq.key}`}
                              type="file"
                              accept="image/*,application/pdf"
                              onChange={(e) => handleMedicalDocUpload(docReq.key, e)}
                              className="sr-only"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {role === 'craftsman' && (
                  <div
                    data-testid="reg-craftsman-fields"
                    className="space-y-3.5 pt-4 border-t border-[#E2DFD7] bg-[#F7F6F2]/70 p-3.5 rounded-2xl"
                  >
                    <div>
                      <div className="text-xs font-bold text-[#121619]">
                        بيانات المهنة والورشة والخبرة
                      </div>
                      <p className="text-[11px] text-[#4B5563] mt-0.5">
                        تساعد العملاء على اختيارك بسرعة وتزيد ثقة طلبات الصيانة المنزلية.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="gw-reg-craft"
                          className="block text-xs font-semibold mb-1"
                        >
                          التخصص المهني *
                        </label>
                        <select
                          id="gw-reg-craft"
                          value={craftSpecialty}
                          onChange={(e) => setCraftSpecialty(e.target.value)}
                          className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl"
                        >
                          {CRAFTSMAN_SPECIALTY_PRESETS.map((sp) => (
                            <option key={sp} value={sp}>
                              {sp}
                            </option>
                          ))}
                          <option value="__custom__">تخصص آخر (حدده)</option>
                        </select>
                      </div>
                      {craftSpecialty === '__custom__' && (
                        <div>
                          <label
                            htmlFor="gw-reg-craft-custom"
                            className="block text-xs font-semibold mb-1"
                          >
                            اكتب تخصصك المهني *
                          </label>
                          <input
                            id="gw-reg-craft-custom"
                            type="text"
                            required
                            value={craftSpecialtyCustom}
                            onChange={(e) =>
                              setCraftSpecialtyCustom(e.target.value)
                            }
                            placeholder="مثال: صيانة مولدات كهربائية"
                            className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl"
                          />
                        </div>
                      )}
                      <div>
                        <label
                          htmlFor="gw-craft-workshop"
                          className="block text-xs font-semibold mb-1"
                        >
                          اسم الورشة / المركز (اختياري)
                        </label>
                        <input
                          id="gw-craft-workshop"
                          type="text"
                          value={workshopName}
                          onChange={(e) => setWorkshopName(e.target.value)}
                          placeholder="مثال: ورشة النور للتبريد"
                          className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="gw-craft-exp"
                          className="block text-xs font-semibold mb-1"
                        >
                          سنوات الخبرة (اختياري)
                        </label>
                        <input
                          id="gw-craft-exp"
                          type="number"
                          min={0}
                          max={60}
                          value={craftExperienceYears}
                          onChange={(e) =>
                            setCraftExperienceYears(e.target.value)
                          }
                          placeholder="مثال: 5"
                          className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="gw-craft-warranty"
                          className="block text-xs font-semibold mb-1"
                        >
                          مدة ضمان العمل بالأيام (اختياري)
                        </label>
                        <input
                          id="gw-craft-warranty"
                          type="number"
                          min={0}
                          max={365}
                          value={craftWarrantyDays}
                          onChange={(e) => setCraftWarrantyDays(e.target.value)}
                          placeholder="مثال: 30"
                          className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="gw-craft-hours"
                          className="block text-xs font-semibold mb-1"
                        >
                          أوقات التوفر والعمل
                        </label>
                        <input
                          id="gw-craft-hours"
                          type="text"
                          list="gw-working-hours-presets"
                          value={craftWorkingHours}
                          onChange={(e) => setCraftWorkingHours(e.target.value)}
                          placeholder="مثال: 8:00 ص - 10:00 م"
                          className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="gw-craft-id-num"
                          className="block text-xs font-semibold mb-1"
                        >
                          رقم البطاقة الشخصية (اختياري للتوثيق)
                        </label>
                        <input
                          id="gw-craft-id-num"
                          type="text"
                          value={nationalIdNumber}
                          onChange={(e) => setNationalIdNumber(e.target.value)}
                          placeholder="يعزز ثقة طلبات الصيانة المنزلية"
                          className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                        />
                      </div>
                      <label className="sm:col-span-2 flex items-center gap-2.5 px-3 py-2.5 min-h-[44px] bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold text-[#121619] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={craftEmergencyAvailable}
                          onChange={(e) =>
                            setCraftEmergencyAvailable(e.target.checked)
                          }
                          className="w-4 h-4 accent-[#0E7C5B]"
                        />
                        <span>أستقبل طلبات الصيانة العاجلة والطوارئ</span>
                      </label>
                    </div>
                    <div>
                      <label
                        htmlFor="gw-craft-bio"
                        className="block text-xs font-semibold mb-1"
                      >
                        وصف الخدمات ومناطق التغطية (اختياري)
                      </label>
                      <textarea
                        id="gw-craft-bio"
                        rows={2}
                        value={craftBio}
                        onChange={(e) => setCraftBio(e.target.value)}
                        placeholder="مثال: تركيب وصيانة منظومات الطاقة الشمسية والانفرترات في جميع مديريات أمانة العاصمة..."
                        className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-xl"
                      />
                    </div>
                    <div className="bg-white border border-[#E2DFD7] rounded-xl p-3 space-y-2">
                      <div className="text-xs font-semibold text-[#121619]">
                        صورة البطاقة الشخصية (اختياري — تسرّع شارة التوثيق)
                      </div>
                      {nationalIdPhoto ? (
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0E7C5B]">
                            <FileCheck2 className="w-4 h-4" />
                            تم إرفاق صورة البطاقة
                          </span>
                          <button
                            type="button"
                            onClick={() => setNationalIdPhoto('')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 bg-white border border-red-200 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            إزالة
                          </button>
                        </div>
                      ) : (
                        <label
                          htmlFor="gw-craft-id-photo"
                          className="flex items-center justify-center gap-2 w-full min-h-[42px] px-3 py-2 bg-[#F7F6F2] border border-dashed border-[#0E7C5B] text-[#0E7C5B] text-xs font-semibold rounded-lg cursor-pointer hover:bg-[#0E7C5B]/5"
                        >
                          <ImagePlus className="w-4 h-4 shrink-0" />
                          <span>
                            {docUploadBusy === 'id'
                              ? 'جاري تجهيز الصورة...'
                              : 'رفع / تصوير البطاقة (اختياري)'}
                          </span>
                        </label>
                      )}
                      <input
                        id="gw-craft-id-photo"
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={(e) => handleDriverPhotoChange('id', e)}
                        className="sr-only"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="gw-reg-address"
                    className="block text-xs font-semibold mb-1"
                  >
                    {role === 'merchant'
                      ? 'العنوان التفصيلي لمقر المتجر *'
                      : isMedicalRole(role)
                        ? 'العنوان التفصيلي للمنشأة الطبية *'
                        : 'العنوان التفصيلي للتوصيل (اختياري)'}
                  </label>
                  <input
                    id="gw-reg-address"
                    type="text"
                    required={role === 'merchant' || isMedicalRole(role)}
                    value={savedAddress}
                    onChange={(e) => setSavedAddress(e.target.value)}
                    placeholder="الشارع، الحي، المعلم الأقرب..."
                    className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl"
                  />
                </div>

                {(role === 'merchant' ||
                  role === 'craftsman' ||
                  isMedicalRole(role)) && (
                  <LocationPickerMap
                    apiKey={mapsApiKey}
                    governorate={governorate}
                    value={pickedLocation}
                    onChange={setPickedLocation}
                    compact
                    title={
                      role === 'merchant'
                        ? 'تحديد موقع المتجر على الخريطة'
                        : isMedicalRole(role)
                          ? 'تحديد موقع المنشأة الطبية على الخريطة'
                          : 'تحديد موقع الورشة / منطقة العمل على الخريطة'
                    }
                    subtitle="يُحفظ الموقع ويظهر للعملاء مع مسافة القرب وزر الاتجاهات المباشرة عبر خرائط جوجل."
                  />
                )}

                {/* Genuine Free Multi-Channel WhatsApp / Telegram / Firebase SMS OTP Verification */}
                <div className="bg-white border border-[#E2DFD7] rounded-xl p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-[#121619]">
                        {config.requireWhatsappOtp
                          ? 'التحقق الإلزامي من رقم الجوال (واتساب / تيليجرام / SMS)'
                          : 'التحقق من رقم الجوال (اختياري حالياً)'}
                      </div>
                      <div className="text-[11px] text-[#4B5563]">
                        {config.requireWhatsappOtp ? (
                          <>
                            رقم التحقق الرسمي عبر واتساب:{' '}
                            <span className="font-mono-num">
                              {config.supportWhatsappNumber}
                            </span>
                          </>
                        ) : (
                          <>
                            يمكنك الضغط على «إنشاء حساب» مباشرة بدون كود تفعيل، أو توثيق رقمك اختيارياً عبر{' '}
                            <span className="font-mono-num">
                              {config.supportWhatsappNumber}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleRequestOtp}
                      disabled={loading}
                      className="px-3.5 py-2 min-h-[44px] text-xs font-semibold bg-[#121619] text-white rounded-xl cursor-pointer"
                    >
                      {otpRequested
                        ? 'إعادة طلب رمز التفعيل'
                        : config.requireWhatsappOtp
                          ? 'طلب رمز التفعيل المجاني'
                          : 'توثيق الرقم اختيارياً'}
                    </button>
                  </div>

                  {otpRequested && (
                    <div className="space-y-2.5 pt-2 border-t border-[#E2DFD7]">
                      {otpAutoDispatched ? (
                        <div className="text-xs bg-[#0E7C5B]/10 border border-[#0E7C5B]/30 text-[#0B6449] p-2.5 rounded-lg">
                          تم إرسال كود التفعيل (6 أرقام) مجاناً عبر{' '}
                          <strong>{otpProviderLabel || 'بوابة واتساب'}</strong>{' '}
                          إلى رقمك <span className="font-mono-num font-bold">{phone}</span>{' '}
                          (مرجع <span className="font-mono-num">{otpChallengeId}</span>).
                        </div>
                      ) : (
                        <div className="space-y-2.5 bg-[#F7F6F2] border border-[#E2DFD7] p-3 rounded-lg text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-[#121619]">
                              خطوات استلام رمز التفعيل عبر واتساب أو القنوات المجانية:
                            </span>
                            <span className="font-mono-num text-[11px] px-2 py-0.5 bg-white border border-[#D1CEC5] rounded text-[#4B5563]">
                              مرجع: {otpChallengeId}
                            </span>
                          </div>

                          <p className="text-[11px] text-[#4B5563] leading-relaxed">
                            1) اضغط زر واتساب لإرسال مرجع التفعيل إلى الرقم الرسمي{' '}
                            <span className="font-mono-num font-semibold text-[#121619]">
                              {config.supportWhatsappNumber}
                            </span>
                            . 2) سيرد عليك الإدارة برمز التفعيل (6 أرقام) عبر واتساب أو يتم اعتماد رقمك تلقائياً خلال ثوانٍ.
                          </p>

                          <div className="flex flex-wrap items-center gap-2">
                            <a
                              href={whatsappUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() =>
                                handleConfirmWhatsappDispatch(
                                  phone,
                                  otpChallengeId,
                                  'register'
                                )
                              }
                              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[44px] bg-[#0E7C5B] text-white font-semibold rounded-xl hover:bg-[#0B6449]"
                            >
                              <MessageCircle className="w-4 h-4" />
                              <span>1. إرسال رسالة واتساب لطلب الرمز</span>
                            </a>

                            {telegramOtpUrl && (
                              <a
                                href={telegramOtpUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[44px] bg-[#0284C7] text-white font-semibold rounded-xl hover:bg-[#0369A1]"
                              >
                                <Send className="w-4 h-4" />
                                <span>توثيق فوري عبر بوت تيليجرام (مجاني)</span>
                              </a>
                            )}

                            <button
                              type="button"
                              disabled={fbSmsBusy || otpVerified}
                              onClick={() => handleRequestFreeFirebaseSms(phone)}
                              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[44px] bg-white border border-[#D1CEC5] text-[#121619] font-semibold rounded-xl hover:bg-[#EEECE6] cursor-pointer disabled:opacity-50"
                            >
                              <Smartphone className="w-4 h-4 text-[#0E7C5B]" />
                              <span>
                                {fbSmsBusy
                                  ? 'جاري إرسال SMS...'
                                  : 'تحقق فوري برسالة SMS (Firebase)'}
                              </span>
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#E2DFD7]">
                            <span
                              className={`text-[11px] font-semibold ${
                                otpVerified
                                  ? 'text-[#0E7C5B]'
                                  : otpDispatched
                                    ? 'text-[#0E7C5B]'
                                    : 'text-[#4B5563]'
                              }`}
                            >
                              {otpVerified
                                ? '✓ تم توثيق رقمك بنجاح — يمكنك إكمال إنشاء الحساب'
                                : otpDispatched
                                  ? '✓ تم فتح رسالة الواتساب — أدخل كود الـ 6 أرقام عند وصوله أو انتظر الاعتماد التلقائي'
                                  : 'بانتظار إرسال رسالة الواتساب أو إدخال كود التفعيل الوارد من الإدارة'}
                            </span>
                            {!otpVerified && (
                              <button
                                type="button"
                                disabled={checkingOtpStatus}
                                onClick={() => refreshOtpStatusNow(phone, 'register')}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#121619] underline cursor-pointer"
                              >
                                <RefreshCw
                                  className={`w-3.5 h-3.5 ${checkingOtpStatus ? 'animate-spin' : ''}`}
                                />
                                <span>تحديث الحالة الآن</span>
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {fbSmsSent && !otpVerified && (
                        <div className="flex flex-wrap gap-2 bg-[#0E7C5B]/5 border border-[#0E7C5B]/30 p-2.5 rounded-xl">
                          <input
                            type="text"
                            aria-label="كود SMS المجاني"
                            value={fbSmsCode}
                            onChange={(e) => setFbSmsCode(e.target.value)}
                            placeholder="أدخل كود SMS الـ 6 أرقام"
                            className="flex-1 min-w-[160px] px-3 py-2 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                          />
                          <button
                            type="button"
                            disabled={fbSmsBusy}
                            onClick={() =>
                              handleConfirmFreeFirebaseSms(
                                phone,
                                'register',
                                otpChallengeId
                              )
                            }
                            className="px-4 py-2 min-h-[44px] bg-[#0E7C5B] text-white text-xs font-semibold rounded-xl cursor-pointer"
                          >
                            {fbSmsBusy ? 'جاري التأكيد...' : 'تأكيد كود SMS'}
                          </button>
                        </div>
                      )}

                      <div className="flex gap-2">
                        <label htmlFor="gw-otp-input" className="sr-only">
                          كود التحقق المكون من 6 أرقام
                        </label>
                        <input
                          id="gw-otp-input"
                          type="text"
                          value={otpInput}
                          disabled={otpVerified}
                          onChange={(e) => setOtpInput(e.target.value)}
                          placeholder="أدخل رمز التفعيل المكون من 6 أرقام (إن وُجد)"
                          className="flex-1 px-3 py-2 min-h-[44px] text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl font-mono-num"
                        />
                        <button
                          type="button"
                          onClick={handleVerifyOtp}
                          disabled={otpVerified || loading || otpInput.trim().length < 4}
                          className={`px-4 py-2 min-h-[44px] text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50 ${
                            otpVerified
                              ? 'bg-[#0E7C5B]/15 text-[#0E7C5B]'
                              : 'bg-[#0E7C5B] text-white'
                          }`}
                        >
                          {otpVerified ? 'تم توثيق الرقم ✓' : 'تأكيد الكود'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <label
                  htmlFor="gw-reg-terms"
                  className="flex items-start gap-2.5 p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl text-xs text-[#1F2937] cursor-pointer"
                >
                  <input
                    id="gw-reg-terms"
                    type="checkbox"
                    checked={termsAccepted}
                    onChange={(e) => setTermsAccepted(e.target.checked)}
                    className="w-4 h-4 mt-0.5 shrink-0 accent-[#0E7C5B]"
                  />
                  <span className="leading-relaxed">
                    أقر بصحة البيانات المدخلة وأوافق على شروط الاستخدام وسياسة الخصوصية ونظام الضمان المالي في منصة كنز اليمن.
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 min-h-[48px] bg-[#0E7C5B] text-white text-sm font-semibold rounded-xl hover:bg-[#0B6449] cursor-pointer"
                >
                  {loading ? 'جاري إنشاء الحساب...' : 'إنشاء حساب'}
                </button>
              </form>
            )}

            {/* MODE 3: FORGOT PASSWORD */}
            {mode === 'forgot' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-[#121619]">
                      نسيت كلمة المرور
                    </h2>
                    <p className="text-xs text-[#4B5563]">
                      استعد كلمة المرور عبر كود التحقق المجاني المرتبط بحسابك
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="text-xs font-semibold text-[#0E7C5B] hover:underline min-h-[44px] px-2 cursor-pointer"
                  >
                    تسجيل الدخول
                  </button>
                </div>

                {forgotStep === 'request' ? (
                  <form onSubmit={handleForgotRequest} className="space-y-4">
                    <div>
                      <label
                        htmlFor="forgot-id-input"
                        className="block text-xs font-semibold text-[#121619] mb-1.5"
                      >
                        اسم المستخدم أو رقم الجوال
                      </label>
                      <input
                        id="forgot-id-input"
                        type="text"
                        required
                        value={forgotIdentifier}
                        onChange={(e) => setForgotIdentifier(e.target.value)}
                        placeholder="أدخل اسم المستخدم أو رقم الجوال المسجل"
                        className="w-full px-3.5 py-3 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-3 min-h-[48px] bg-[#121619] text-white text-sm font-semibold rounded-xl hover:bg-[#272D33] cursor-pointer"
                    >
                      {loading ? 'جاري إرسال الكود...' : 'إرسال كود الاستعادة'}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleForgotReset} className="space-y-3.5">
                    <div className="bg-white border border-[#E2DFD7] rounded-xl p-3.5 space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[#4B5563]">
                          طلب استعادة للرقم المرتبط{' '}
                          <strong className="font-mono-num text-[#121619]">
                            {forgotMaskedPhone}
                          </strong>
                        </span>
                        <span className="font-mono-num text-[11px] px-2 py-0.5 bg-[#F7F6F2] border border-[#D1CEC5] rounded text-[#4B5563]">
                          مرجع: {forgotChallengeId}
                        </span>
                      </div>

                      {forgotAutoDispatched ? (
                        <div className="p-2.5 bg-[#0E7C5B]/10 border border-[#0E7C5B]/30 text-[#0B6449] rounded-lg">
                          تم إرسال كود الاستعادة مجاناً عبر{' '}
                          <strong>{forgotProviderLabel || 'بوابة واتساب'}</strong>{' '}
                          إلى رقمك المسجل.
                        </div>
                      ) : (
                        <div className="space-y-2 bg-[#F7F6F2] p-2.5 rounded-lg">
                          <p className="text-[11px] text-[#4B5563]">
                            أرسل طلب الاستعادة عبر واتساب أو استخدم تيليجرام / SMS المجاني لتأكيد ملكية الرقم فوراً.
                          </p>
                          <div className="flex flex-wrap items-center gap-2">
                            {forgotWhatsappUrl && (
                              <a
                                href={forgotWhatsappUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() =>
                                  handleConfirmWhatsappDispatch(
                                    forgotPhone,
                                    forgotChallengeId,
                                    'forgot'
                                  )
                                }
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] bg-[#0E7C5B] text-white font-semibold rounded-xl hover:bg-[#0B6449]"
                              >
                                <MessageCircle className="w-4 h-4" />
                                <span>إرسال طلب الاستعادة عبر واتساب</span>
                              </a>
                            )}
                            {forgotTelegramUrl && (
                              <a
                                href={forgotTelegramUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] bg-[#0284C7] text-white font-semibold rounded-xl hover:bg-[#0369A1]"
                              >
                                <Send className="w-4 h-4" />
                                <span>تيليجرام المجاني</span>
                              </a>
                            )}
                            <button
                              type="button"
                              disabled={fbSmsBusy || forgotOtpVerified}
                              onClick={() => handleRequestFreeFirebaseSms(forgotPhone)}
                              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] bg-white border border-[#D1CEC5] text-[#121619] font-semibold rounded-xl hover:bg-[#EEECE6] cursor-pointer disabled:opacity-50"
                            >
                              <Smartphone className="w-4 h-4 text-[#0E7C5B]" />
                              <span>SMS مجاني (Firebase)</span>
                            </button>
                            {forgotOtpVerified ? (
                              <span className="text-[11px] font-bold text-[#0E7C5B]">
                                ✓ تم توثيق رقمك — يمكنك تعيين كلمة المرور الآن
                              </span>
                            ) : forgotDispatched ? (
                              <div className="w-full flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#E2DFD7]">
                                <span className="text-[11px] font-semibold text-[#0E7C5B]">
                                  ✓ تم إرسال رسالة الواتساب — بانتظار الاعتماد أو الكود
                                </span>
                                <button
                                  type="button"
                                  disabled={checkingOtpStatus}
                                  onClick={() => refreshOtpStatusNow(forgotPhone, 'forgot')}
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#121619] underline cursor-pointer"
                                >
                                  <RefreshCw
                                    className={`w-3.5 h-3.5 ${checkingOtpStatus ? 'animate-spin' : ''}`}
                                  />
                                  <span>تحديث الحالة الآن</span>
                                </button>
                              </div>
                            ) : null}
                          </div>
                        </div>
                      )}
                    </div>

                    {fbSmsSent && !forgotOtpVerified && (
                      <div className="flex flex-wrap gap-2 bg-[#0E7C5B]/5 border border-[#0E7C5B]/30 p-2.5 rounded-xl">
                        <input
                          type="text"
                          aria-label="كود SMS لاستعادة كلمة المرور"
                          value={fbSmsCode}
                          onChange={(e) => setFbSmsCode(e.target.value)}
                          placeholder="أدخل كود SMS الـ 6 أرقام"
                          className="flex-1 min-w-[160px] px-3 py-2 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                        />
                        <button
                          type="button"
                          disabled={fbSmsBusy}
                          onClick={() =>
                            handleConfirmFreeFirebaseSms(
                              forgotPhone,
                              'reset',
                              forgotChallengeId
                            )
                          }
                          className="px-4 py-2 min-h-[44px] bg-[#0E7C5B] text-white text-xs font-semibold rounded-xl cursor-pointer"
                        >
                          {fbSmsBusy ? 'جاري التأكيد...' : 'تأكيد كود SMS'}
                        </button>
                      </div>
                    )}

                    {!forgotOtpVerified && (
                      <div>
                        <label
                          htmlFor="forgot-otp-input"
                          className="block text-xs font-semibold mb-1"
                        >
                          كود التحقق المستلم
                        </label>
                        <input
                          id="forgot-otp-input"
                          type="text"
                          required
                          value={forgotOtpInput}
                          onChange={(e) => setForgotOtpInput(e.target.value)}
                          placeholder="أدخل كود الـ 6 أرقام"
                          className="w-full px-3.5 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                        />
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="forgot-new-pass"
                        className="block text-xs font-semibold mb-1"
                      >
                        كلمة المرور الجديدة
                      </label>
                      <input
                        id="forgot-new-pass"
                        type="password"
                        required
                        minLength={8}
                        value={forgotNewPass}
                        onChange={(e) => setForgotNewPass(e.target.value)}
                        placeholder="8 أحرف على الأقل"
                        className="w-full px-3.5 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="forgot-confirm-pass"
                        className="block text-xs font-semibold mb-1"
                      >
                        تأكيد كلمة المرور الجديدة
                      </label>
                      <input
                        id="forgot-confirm-pass"
                        type="password"
                        required
                        minLength={8}
                        value={forgotConfirmPass}
                        onChange={(e) => setForgotConfirmPass(e.target.value)}
                        placeholder="أعد كتابة كلمة المرور الجديدة"
                        className="w-full px-3.5 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                      />
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="submit"
                        disabled={loading}
                        className="flex-1 py-3 min-h-[48px] bg-[#0E7C5B] text-white text-sm font-semibold rounded-xl hover:bg-[#0B6449] cursor-pointer"
                      >
                        {loading ? 'جاري الحفظ...' : 'حفظ كلمة المرور الجديدة'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setForgotStep('request')}
                        className="px-4 py-3 min-h-[48px] border border-[#D1CEC5] bg-white text-xs font-semibold rounded-xl cursor-pointer"
                      >
                        تغيير الحساب
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
        </div>
      </div>
      <div id="kanz-recaptcha-box" aria-hidden="true" />
    </div>
  );
};
