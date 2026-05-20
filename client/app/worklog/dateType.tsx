export type DateStatus =
  | "workday"
  | "holiday"
  | "annual_leave"
  | "half_leave_am"
  | "half_leave_pm"
  | "core_leave"
  | "holiday_work"
  | "bereavement_leave";

interface DayDate {
  date: Date;
  status: DateStatus;
  label: string;
}
