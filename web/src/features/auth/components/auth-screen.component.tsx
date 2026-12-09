import { useState, type FormEvent } from "react";
import { useAuth } from "../hooks/use-auth.hook";

type AuthMode = "login" | "register";

interface FieldErrors {
    name?: string;
    email?: string;
    password?: string;
}

const INPUT_BASE =
    "h-12 w-full rounded-xl border bg-black/25 pl-11 text-base text-white placeholder:text-slate-500 outline-none transition-all duration-200 focus:border-indigo-500/50 focus:ring-2 focus:ring-indigo-500/20 [font:inherit]";
const INPUT_OK = "border-white/[0.08] hover:border-white/20";
const INPUT_ERROR = "border-red-500/30 bg-red-500/5";
const LABEL_CLASS = "mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-300";
const FIELD_ERROR_CLASS = "mt-1.5 block animate-auth-pop text-xs font-medium text-red-400";

function BrandLogo() {
    return (
        <span className="inline-flex items-center gap-2.5">
            <span className="grid h-9 w-9 flex-shrink-0 place-items-center rounded-[10px] bg-gradient-to-br from-brand-violet to-brand-indigo shadow-lg shadow-violet-600/30">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="16" y1="13" x2="8" y2="13" />
                    <line x1="16" y1="17" x2="8" y2="17" />
                </svg>
            </span>
            <span className="text-[17px] font-bold tracking-tight text-white">Vitae</span>
            <span className="-ml-1 rounded-full bg-gradient-to-r from-brand-violet to-brand-indigo px-2 py-0.5 text-[10px] font-bold tracking-wider text-white shadow-md shadow-violet-600/30">
                STUDIO
            </span>
        </span>
    );
}

function SparkleIcon() {
    return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="flex-shrink-0">
            <path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4L12 2z" />
        </svg>
    );
}

function SpinnerIcon() {
    return (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true" className="flex-shrink-0 animate-spin">
            <path d="M21 12a9 9 0 1 1-6.2-8.56" />
        </svg>
    );
}

function CheckIcon() {
    return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mt-0.5 flex-shrink-0 text-violet-300">
            <polyline points="20 6 9 17 4 12" />
        </svg>
    );
}

function MiniResumePreview() {
    return (
        <div
            aria-hidden="true"
            className="relative mt-7 w-full max-w-sm rounded-2xl border border-white/[0.08] bg-white/[0.04] p-5 shadow-2xl backdrop-blur-md sm:max-w-md lg:mt-9 lg:max-w-lg"
        >
            <span className="absolute -top-3 right-4 inline-flex animate-auth-pop items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 backdrop-blur-md">
                ✦ Ajustado para 1 página (A4)
            </span>
            <span className="block h-3 w-2/5 rounded-full bg-white/70" />
            <span className="mt-3 block h-2 w-3/4 rounded-full bg-white/15" />
            <span className="mt-2.5 block h-2 w-5/6 rounded-full bg-gradient-to-r from-violet-500/70 to-indigo-400/50" />
            <span className="mt-2.5 block h-2 w-2/3 rounded-full bg-white/10" />
            <span className="mt-2.5 block h-2 w-4/5 rounded-full bg-white/10" />
            <span className="mt-4 block h-3 w-1/3 rounded-full bg-white/60" />
            <span className="mb-5 mt-2.5 block h-2 w-3/5 rounded-full bg-white/10" />
            <span className="absolute bottom-4 right-4 rounded-full border border-violet-400/30 bg-violet-500/15 px-2.5 py-1 text-[11px] font-bold text-violet-200 lg:bottom-5 lg:left-5 lg:right-auto">
                96% ATS
            </span>
            <span className="absolute right-4 top-1/2 hidden -translate-y-1/2 items-center gap-1.5 rounded-full border border-indigo-400/30 bg-indigo-500/15 px-2.5 py-1 text-[11px] font-semibold text-indigo-200 lg:inline-flex">
                ✦ AI Engine
            </span>
        </div>
    );
}

export default function AuthScreen() {
    const { login, register } = useAuth();
    const [mode, setMode] = useState<AuthMode>("login");
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const validate = (): boolean => {
        const errors: FieldErrors = {};
        if (mode === "register" && name.trim().length < 2) {
            errors.name = "Informe seu nome (mínimo de 2 caracteres).";
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
            errors.email = "Informe um e-mail válido.";
        }
        if (mode === "register" && password.length < 8) {
            errors.password = "Use no mínimo 8 caracteres.";
        } else if (mode === "login" && password.length === 0) {
            errors.password = "Informe sua senha.";
        }
        setFieldErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleSubmit = async (event: FormEvent) => {
        event.preventDefault();
        setErrorMessage(null);
        setNoticeMessage(null);
        if (!validate()) return;
        setIsSubmitting(true);
        try {
            if (mode === "register") {
                await register(name, email, password);
            } else {
                await login(email, password);
            }
        } catch (error) {
            setErrorMessage(error instanceof Error ? error.message : "Não foi possível concluir a autenticação.");
        } finally {
            setIsSubmitting(false);
        }
    };

    const switchMode = (next: AuthMode) => {
        setMode(next);
        setErrorMessage(null);
        setNoticeMessage(null);
        setFieldErrors({});
    };

    const clearFieldError = (field: keyof FieldErrors) => {
        setFieldErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
    };

    const handleForgotPassword = () => {
        setErrorMessage(null);
        setNoticeMessage(
            "A recuperação de senha por e-mail ainda não está disponível. Se você perdeu o acesso, crie uma nova conta com outro e-mail."
        );
    };

    return (
        <div className="no-print relative h-dvh overflow-y-auto overflow-x-clip bg-brand-obsidian font-sans text-white [color-scheme:dark]">
            {/* Atmosfera: malha de pontos + spotlights violeta/indigo */}
            <div
                aria-hidden="true"
                className="pointer-events-none fixed inset-0 bg-[radial-gradient(#ffffff08_1px,transparent_1px)] [background-size:24px_24px]"
            />
            <div
                aria-hidden="true"
                className="pointer-events-none fixed -top-36 left-1/2 h-96 w-[42rem] max-w-none -translate-x-1/2 rounded-full bg-brand-violet/10 blur-[120px]"
            />
            <div
                aria-hidden="true"
                className="pointer-events-none fixed -bottom-44 right-[-12%] h-[26rem] w-[36rem] max-w-none rounded-full bg-[#4F46E5]/10 blur-[120px]"
            />

            <div className="relative z-10 mx-auto flex min-h-full w-full max-w-6xl flex-col px-4 pb-12 pt-4 sm:px-6 lg:grid lg:grid-cols-2 lg:items-center lg:gap-14 lg:px-8 lg:py-10">
                {/* Topo compacto (mobile) */}
                <header className="mb-8 flex items-center justify-between lg:hidden">
                    <BrandLogo />
                    <span className="hidden items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-300 backdrop-blur-md min-[420px]:inline-flex">
                        <span className="text-violet-300">✦</span> AI Builder
                    </span>
                </header>

                {/* Coluna hero / benefícios */}
                <section className="flex flex-col items-center text-center lg:items-start lg:text-left">
                    <div className="hidden lg:block">
                        <BrandLogo />
                    </div>
                    <span className="mt-8 hidden items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-1 text-xs font-medium text-slate-300 lg:mt-10 lg:inline-flex">
                        <span className="text-violet-300">✦</span> AI-Powered
                    </span>
                    <h1 className="mt-4 max-w-md text-balance text-[26px] font-bold leading-[1.15] tracking-tight text-white sm:text-3xl lg:mt-5 lg:max-w-none lg:text-5xl lg:leading-[1.08]">
                        Seu próximo passo,{" "}
                        <span className="bg-gradient-to-r from-violet-400 to-indigo-400 bg-clip-text text-transparent">
                            em uma página.
                        </span>
                    </h1>
                    <p className="mt-3 max-w-sm text-sm leading-relaxed text-slate-400 lg:hidden">
                        Otimize seu currículo com inteligência artificial calibrada para cada vaga.
                    </p>
                    <p className="mt-5 hidden max-w-md text-base leading-relaxed text-slate-400 lg:block">
                        Mantenha um perfil mestre completo e gere uma versão sob medida para cada vaga — calibrada para
                        uma folha A4, sem inventar experiência.
                    </p>

                    <MiniResumePreview />

                    <ul className="m-0 mt-9 hidden list-none flex-col gap-3.5 p-0 text-sm font-medium text-slate-200 lg:flex">
                        <li className="flex items-start gap-2.5">
                            <CheckIcon />
                            Perfil mestre e bagagens salvos na nuvem, por usuário
                        </li>
                        <li className="flex items-start gap-2.5">
                            <CheckIcon />
                            Texto colado ou link do LinkedIn, com o mesmo prompt
                        </li>
                        <li className="flex items-start gap-2.5">
                            <CheckIcon />
                            Gemini, OpenAI ou 9router — chaves criptografadas em AES-256
                        </li>
                    </ul>
                </section>

                {/* Card de autenticação */}
                <main className="mx-auto mt-8 w-full max-w-md lg:mx-0 lg:mt-0 lg:max-w-none">
                    <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-6 shadow-2xl ring-1 ring-white/5 backdrop-blur-xl">
                        <div className="hidden flex-col items-center text-center lg:flex">
                            <BrandLogo />
                            <p className="mt-3 text-sm text-slate-400">
                                Entre para continuar com seus currículos e configurações de IA.
                            </p>
                        </div>

                        <div
                            className="relative mt-0 grid grid-cols-2 rounded-full border border-white/[0.08] bg-black/30 p-1 lg:mt-6"
                            role="tablist"
                            aria-label="Entrar ou criar conta"
                        >
                            <span
                                aria-hidden="true"
                                className={`absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-gradient-to-r from-violet-600/80 to-indigo-500/80 shadow-lg shadow-violet-600/25 transition-transform duration-300 ease-out motion-reduce:transition-none ${
                                    mode === "register" ? "translate-x-full" : "translate-x-0"
                                }`}
                            />
                            <button
                                type="button"
                                role="tab"
                                aria-selected={mode === "login"}
                                className={`relative z-10 min-h-11 cursor-pointer appearance-none rounded-full border-0 bg-transparent px-3 text-sm font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60 [font:inherit] ${
                                    mode === "login" ? "text-white" : "text-slate-400 hover:text-slate-200"
                                }`}
                                onClick={() => switchMode("login")}
                            >
                                Entrar
                            </button>
                            <button
                                type="button"
                                role="tab"
                                aria-selected={mode === "register"}
                                className={`relative z-10 min-h-11 cursor-pointer appearance-none rounded-full border-0 bg-transparent px-3 text-sm font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60 [font:inherit] ${
                                    mode === "register" ? "text-white" : "text-slate-400 hover:text-slate-200"
                                }`}
                                onClick={() => switchMode("register")}
                            >
                                Criar conta
                            </button>
                        </div>

                        <form className="mt-5 flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
                            {mode === "register" && (
                                <div className="animate-auth-pop">
                                    <label htmlFor="auth-name" className={LABEL_CLASS}>
                                        Nome
                                    </label>
                                    <div className="relative">
                                        <svg className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
                                        <input
                                            id="auth-name"
                                            type="text"
                                            autoComplete="name"
                                            value={name}
                                            onChange={(e) => { setName(e.target.value); clearFieldError("name"); }}
                                            placeholder="Seu nome"
                                            aria-invalid={Boolean(fieldErrors.name)}
                                            aria-describedby={fieldErrors.name ? "auth-name-error" : undefined}
                                            className={`${INPUT_BASE} ${fieldErrors.name ? INPUT_ERROR : INPUT_OK}`}
                                        />
                                    </div>
                                    {fieldErrors.name && (
                                        <span id="auth-name-error" className={FIELD_ERROR_CLASS}>
                                            {fieldErrors.name}
                                        </span>
                                    )}
                                </div>
                            )}

                            <div>
                                <label htmlFor="auth-email" className={LABEL_CLASS}>
                                    E-mail
                                </label>
                                <div className="relative">
                                    <svg className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-8.97 5.7a2 2 0 0 1-2.06 0L2 7" /></svg>
                                    <input
                                        id="auth-email"
                                        type="email"
                                        autoComplete="email"
                                        value={email}
                                        onChange={(e) => { setEmail(e.target.value); clearFieldError("email"); }}
                                        placeholder="voce@empresa.com"
                                        aria-invalid={Boolean(fieldErrors.email)}
                                        aria-describedby={fieldErrors.email ? "auth-email-error" : undefined}
                                        className={`${INPUT_BASE} ${fieldErrors.email ? INPUT_ERROR : INPUT_OK}`}
                                    />
                                </div>
                                {fieldErrors.email && (
                                    <span id="auth-email-error" className={FIELD_ERROR_CLASS}>
                                        {fieldErrors.email}
                                    </span>
                                )}
                            </div>

                            <div>
                                <label htmlFor="auth-password" className={LABEL_CLASS}>
                                    Senha
                                </label>
                                <div className="relative">
                                    <svg className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
                                    <input
                                        id="auth-password"
                                        type={showPassword ? "text" : "password"}
                                        autoComplete={mode === "register" ? "new-password" : "current-password"}
                                        value={password}
                                        onChange={(e) => { setPassword(e.target.value); clearFieldError("password"); }}
                                        placeholder={mode === "register" ? "Mínimo de 8 caracteres" : "Sua senha"}
                                        aria-invalid={Boolean(fieldErrors.password)}
                                        aria-describedby={fieldErrors.password ? "auth-password-error" : undefined}
                                        className={`${INPUT_BASE} pr-20 ${fieldErrors.password ? INPUT_ERROR : INPUT_OK}`}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword((v) => !v)}
                                        aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                                        aria-pressed={showPassword}
                                        className="absolute right-1.5 top-1/2 h-9 -translate-y-1/2 cursor-pointer appearance-none rounded-lg border-0 bg-transparent px-2.5 text-xs font-semibold text-indigo-300 transition-colors duration-200 hover:bg-white/5 hover:text-indigo-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60 [font:inherit]"
                                    >
                                        {showPassword ? "Ocultar" : "Mostrar"}
                                    </button>
                                </div>
                                {fieldErrors.password && (
                                    <span id="auth-password-error" className={FIELD_ERROR_CLASS}>
                                        {fieldErrors.password}
                                    </span>
                                )}
                                {mode === "login" && (
                                    <div className="mt-2 flex justify-end">
                                        <button
                                            type="button"
                                            onClick={handleForgotPassword}
                                            className="cursor-pointer appearance-none border-0 bg-transparent text-xs font-medium text-slate-400 underline decoration-slate-600 underline-offset-4 transition-colors duration-200 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60 [font:inherit]"
                                        >
                                            Esqueceu a senha?
                                        </button>
                                    </div>
                                )}
                            </div>

                            {errorMessage && (
                                <div className="animate-auth-pop rounded-xl border border-red-500/30 bg-red-500/5 px-3.5 py-3 text-sm text-red-400" role="alert">
                                    {errorMessage}
                                </div>
                            )}
                            {noticeMessage && (
                                <div className="animate-auth-pop rounded-xl border border-indigo-500/30 bg-indigo-500/5 px-3.5 py-3 text-sm text-indigo-300" role="status">
                                    {noticeMessage}
                                </div>
                            )}

                            <button
                                type="submit"
                                disabled={isSubmitting}
                                aria-busy={isSubmitting}
                                className="inline-flex h-12 w-full cursor-pointer appearance-none items-center justify-center gap-2 rounded-xl border-0 bg-gradient-to-r from-brand-violet to-brand-indigo text-[15px] font-semibold text-white shadow-[0_8px_30px_-6px_rgba(124,58,237,0.55)] transition-all duration-200 hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70 [font:inherit]"
                            >
                                {isSubmitting ? (
                                    <>
                                        <SpinnerIcon />
                                        {mode === "register" ? "Criando conta…" : "Entrando…"}
                                    </>
                                ) : (
                                    <>
                                        {mode === "register" ? "Criar conta e entrar" : "Entrar no Vitae Studio"}
                                        <SparkleIcon />
                                    </>
                                )}
                            </button>
                        </form>

                        <p className="m-0 mt-4 text-center text-xs leading-relaxed text-slate-500">
                            Sua sessão é renovada automaticamente • Dados salvos e criptografados na sua conta
                        </p>
                    </div>
                </main>
            </div>
        </div>
    );
}
