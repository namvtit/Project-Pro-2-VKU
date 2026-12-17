import React from "react";
import Dropdown from "components/dropdown";
import { FiAlignJustify } from "react-icons/fi";
import { Link } from "react-router-dom";
import { FiSearch } from "react-icons/fi";
import { RiMoonFill, RiSunFill } from "react-icons/ri";
import { IoMdNotificationsOutline } from "react-icons/io";
import {
  MdOutlineInventory2,
  MdOutlineCalendarMonth,
  MdOutlineLanguage,
  MdOutlineCheck,
} from "react-icons/md";
import avatar from "assets/img/avatars/avatar4.png";
import { useTranslation } from "i18n/translations";

const Navbar = (props) => {
  const { onOpenSidenav, brandText } = props;
  const [darkmode, setDarkmode] = React.useState(false);
  const { t, language, setLanguage } = useTranslation();
  const signedIn = Boolean(localStorage.getItem("chefone_token"));
  const signOut = () => {
    localStorage.removeItem("chefone_token");
    localStorage.removeItem("chefone_profile");
    window.dispatchEvent(new Event("chefone-session"));
  };
  const translatedBrandText = t.routeByName?.[brandText] || brandText;

  return (
    <nav className="sticky top-4 z-40 flex flex-row flex-wrap items-center justify-between rounded-2xl border border-gray-200/60 bg-[#FAF8F5]/80 px-4 py-2.5 backdrop-blur-xl dark:border-white/10 dark:bg-[#151A14]/80">
      <div className="ml-[4px]">
        <span className="text-xs font-semibold uppercase tracking-wider text-brand-500 dark:text-brand-300">
          {t.navbar.badge}
        </span>
        <p className="shrink text-[28px] capitalize text-navy-700 dark:text-white">
          <Link
            to="#"
            className="font-bold capitalize hover:text-brand-600 dark:hover:text-brand-300 transition-colors"
          >
            {translatedBrandText}
          </Link>
        </p>
      </div>

      <div className="relative mt-[3px] flex h-[56px] w-[355px] flex-grow items-center justify-around gap-2 rounded-full border border-gray-200/80 bg-[#FDFCF9] px-2.5 py-2 shadow-lg shadow-shadow-500 dark:border-white/10 dark:!bg-navy-800 dark:shadow-none md:w-[365px] md:flex-grow-0 md:gap-1 xl:w-[365px] xl:gap-2">
        <div className="flex h-full items-center rounded-full bg-lightPrimary text-navy-700 dark:bg-navy-900 dark:text-white xl:w-[225px]">
          <p className="pl-3 pr-2 text-xl">
            <FiSearch className="h-4 w-4 text-brand-500 dark:text-brand-300" />
          </p>
          <input
            type="text"
            placeholder={t.navbar.searchPlaceholder}
            className="block h-full w-full rounded-full bg-lightPrimary pr-3 text-sm font-medium text-navy-700 outline-none placeholder:!text-gray-400 dark:bg-navy-900 dark:text-white dark:placeholder:!text-gray-400 sm:w-fit"
          />
        </div>
        <span
          className="flex cursor-pointer text-xl text-gray-600 dark:text-white xl:hidden"
          onClick={onOpenSidenav}
        >
          <FiAlignJustify className="h-5 w-5" />
        </span>
        {/* Notifications */}
        <Dropdown
          button={
            <p className="cursor-pointer">
              <IoMdNotificationsOutline className="h-4 w-4 text-gray-600 dark:text-white" />
            </p>
          }
          animation="origin-[65%_0%] md:origin-top-right transition-all duration-300 ease-in-out"
          children={
            <div className="flex w-[360px] flex-col gap-3 rounded-[20px] border border-gray-200/70 bg-[#FDFCF9] p-4 shadow-xl shadow-shadow-500 dark:border-white/10 dark:!bg-navy-700 dark:text-white dark:shadow-none sm:w-[460px]">
              <div className="flex items-center justify-between">
                <p className="text-base font-bold text-navy-700 dark:text-white">
                  {t.navbar.notifications}
                </p>
                <p className="cursor-pointer text-sm font-bold text-brand-600 dark:text-brand-300">
                  {t.navbar.markAllRead}
                </p>
              </div>

              <button className="flex w-full items-center">
                <div className="flex h-full w-[85px] items-center justify-center rounded-xl bg-gradient-to-b from-amber-400 to-orange-500 py-4 text-2xl text-white">
                  <MdOutlineInventory2 className="h-6 w-6" />
                </div>
                <div className="ml-2 flex h-full w-full flex-col justify-center rounded-lg px-1 text-sm">
                  <p className="mb-1 text-left text-base font-bold text-gray-900 dark:text-white">
                    {t.navbar.notifExpiringTitle}
                  </p>
                  <p className="font-base text-left text-xs text-gray-600 dark:text-gray-300">
                    {t.navbar.notifExpiringDesc}
                  </p>
                </div>
              </button>

              <button className="flex w-full items-center">
                <div className="flex h-full w-[85px] items-center justify-center rounded-xl bg-gradient-to-b from-brand-400 to-brand-500 py-4 text-2xl text-white">
                  <MdOutlineCalendarMonth className="h-6 w-6" />
                </div>
                <div className="ml-2 flex h-full w-full flex-col justify-center rounded-lg px-1 text-sm">
                  <p className="mb-1 text-left text-base font-bold text-gray-900 dark:text-white">
                    {t.navbar.notifMealPlanTitle}
                  </p>
                  <p className="font-base text-left text-xs text-gray-600 dark:text-gray-300">
                    {t.navbar.notifMealPlanDesc}
                  </p>
                </div>
              </button>
            </div>
          }
          classNames={"py-2 top-4 -left-[230px] md:-left-[440px] w-max"}
        />
        {/* Dark Mode Toggle */}
        <div
          className="cursor-pointer text-gray-600"
          onClick={() => {
            if (darkmode) {
              document.body.classList.remove("dark");
              setDarkmode(false);
            } else {
              document.body.classList.add("dark");
              setDarkmode(true);
            }
          }}
        >
          {darkmode ? (
            <RiSunFill className="h-4 w-4 text-gray-600 dark:text-white" />
          ) : (
            <RiMoonFill className="h-4 w-4 text-gray-600 dark:text-white" />
          )}
        </div>
        {/* Profile & Dropdown */}
        <Dropdown
          button={
            <img
              className="h-10 w-10 cursor-pointer rounded-full ring-2 ring-brand-200/80 transition hover:ring-brand-400"
              src={avatar}
              alt="Chef Profile"
            />
          }
          children={
            <div className="flex w-60 flex-col justify-start rounded-[20px] border border-gray-200/75 bg-[#FDFCF9] bg-cover bg-no-repeat shadow-xl shadow-shadow-500 dark:border-white/10 dark:!bg-navy-700 dark:text-white dark:shadow-none">
              <div className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-navy-700 dark:text-white">
                    {t.navbar.heyChef}
                  </p>
                  <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-bold uppercase text-brand-600 dark:bg-brand-900/40 dark:text-brand-300">
                    {language === "vi" ? "VI" : "EN"}
                  </span>
                </div>
              </div>
              <div className="h-px w-full bg-gray-200 dark:bg-white/20" />

              <div className="flex flex-col p-4">
                <Link
                  to="/admin/my-recipes"
                  className="text-sm font-medium text-gray-800 transition hover:text-brand-600 dark:text-white dark:hover:text-brand-300"
                >
                  {t.navbar.myRecipes}
                </Link>

                {/* Language Switcher inside Avatar menu */}
                <div className="my-3 h-px w-full bg-gray-200/80 dark:bg-white/10" />
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  <MdOutlineLanguage className="h-4 w-4 text-brand-500" />
                  <span>{t.navbar.languageLabel}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setLanguage("vi")}
                  className={`mt-1 flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-sm transition ${
                    language === "vi"
                      ? "bg-brand-50 font-semibold text-brand-600 dark:bg-brand-900/40 dark:text-brand-300"
                      : "text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-navy-600"
                  }`}
                >
                  <span>🇻🇳 Tiếng Việt</span>
                  {language === "vi" && <MdOutlineCheck className="h-4 w-4 text-brand-500" />}
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage("en")}
                  className={`mt-1 flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-sm transition ${
                    language === "en"
                      ? "bg-brand-50 font-semibold text-brand-600 dark:bg-brand-900/40 dark:text-brand-300"
                      : "text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-navy-600"
                  }`}
                >
                  <span>🇬🇧 Tiếng Anh (English)</span>
                  {language === "en" && <MdOutlineCheck className="h-4 w-4 text-brand-500" />}
                </button>

                <div className="my-3 h-px w-full bg-gray-200/80 dark:bg-white/10" />
                <Link
                  to="/auth/sign-in"
                  onClick={signedIn ? signOut : undefined}
                  className="text-sm font-medium text-red-500 transition duration-150 ease-out hover:text-red-600 hover:ease-in"
                >
                  {signedIn ? t.navbar.logOut : language === "vi" ? "Đăng nhập" : "Sign In"}
                </Link>
              </div>
            </div>
          }
          classNames={"py-2 top-8 -left-[195px] w-max"}
        />
      </div>
    </nav>
  );
};

export default Navbar;
