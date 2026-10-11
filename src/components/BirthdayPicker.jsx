import DatePicker, { formatIsoDate, parseIsoDate } from "@/components/DatePicker";

// Thin birthday-flavored wrapper around the generic DatePicker — kept as
// its own component (rather than inlining DatePicker everywhere) so every
// existing call site (register.jsx, profile.jsx, request-document.jsx,
// StaffAccountsPage.jsx) keeps working unchanged, and so "date of birth"
// keeps its own sensible defaults (defaults to browsing ~25 years back,
// never a future date).
export const parseBirthday = parseIsoDate;
export const formatBirthday = formatIsoDate;

export default function BirthdayPicker({ value, onChange, invalid = false }) {
  const today = new Date();
  return (
    <DatePicker
      value={value}
      onChange={onChange}
      invalid={invalid}
      placeholder="Select your date of birth"
      startMonth={new Date(1920, 0)}
      endMonth={today}
      defaultMonthFallback={new Date(today.getFullYear() - 25, 0, 1)}
    />
  );
}
