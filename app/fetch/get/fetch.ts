import axios from "axios";

export const getOrders = async () => {
  try {
    const res = await axios.get("/api/get/get-orders");
    return res;
  } catch (error) {
    console.error("Failed to fetch orders", error);
  }
};

export const getUnits = async (customerId?: string) => {
  try {
    const url = customerId
      ? `/api/get/get-others?customer_id=${encodeURIComponent(customerId)}`
      : "/api/get/get-others";
    const res = await axios.get(url);
    return res;
  } catch (error) {
    console.error("Failed to fetch units", error);
  }
};

export const getCustomers = async () => {
  try {
    const res = await axios.get("/api/get/get-customers");
    return res;
  } catch (error) {
    console.error("Failed to fetch customers", error);
  }
};

export const getServices = async () => {
  try {
    const res = await axios.get("/api/get/get-services");
    return res;
  } catch (error) {
    console.error("Failed to fetch services", error);
  }
};

export const getUsers = async () => {
  try {
    const res = await axios.get("/api/get/get-users");
    return res;
  } catch (error) {
    console.error("Failed to fetch users", error);
  }
};

export const getCustomerAddresses = async (customerId: string) => {
  try {
    const res = await axios.get(
      `/api/customer-addresses?customer_id=${encodeURIComponent(customerId)}`,
    );
    return res;
  } catch (error) {
    console.error("Failed to fetch customer addresses", error);
  }
};

export const getServiceOrders = async () => {
  try {
    const res = await axios.get("/api/get/get-service-orders");
    return res;
  } catch (error) {
    console.error("Failed to fetch service orders", error);
  }
};

export const getOrder = async (id: string) => {
  try {
    const res = await axios.get(`/api/get/get-order/${id}`);
    return res;
  } catch (error) {
    console.error("Failed to fetch order", error);
  }
};

export const getOffers = async () => {
  try {
    const res = await axios.get("/api/get/get-offers");
    return res;
  } catch (error) {
    console.error("Failed to fetch offers", error);
  }
};

export const getOffer = async (id: string) => {
  try {
    const res = await axios.get(`/api/get/get-offer/${id}`);
    return res;
  } catch (error) {
    console.error("Failed to fetch offer", error);
  }
};

export const getDashboardData = async () => {
  try {
    const res = await axios.get("/api/get/get-dashboard");
    return res;
  } catch (error) {
    console.error("Failed to fetch dashboard data", error);
  }
};

export const getCommissions = async (params?: {
  user_id?: string;
  status?: string;
  period_start?: string;
  period_end?: string;
}) => {
  try {
    const res = await axios.get("/api/get/get-commissions", { params });
    return res;
  } catch (error) {
    console.error("Failed to fetch commissions", error);
  }
};

export const getAttendance = async (params?: {
  user_id?: string;
  date?: string;
  start_date?: string;
  end_date?: string;
  limit?: number;
}) => {
  try {
    const res = await axios.get("/api/get/get-attendance", { params });
    return res;
  } catch (error) {
    console.error("Failed to fetch attendance", error);
  }
};

export const getServerTime = async () => {
  try {
    const res = await axios.get<{
      iso: string;
      timestamp: number;
      date: string;
      time: string;
      formattedDate: string;
    }>("/api/get/get-server-time");
    return res;
  } catch (error) {
    console.error("Failed to fetch server time", error);
  }
};

export const getExpenditureCategories = async () => {
  try {
    const res = await axios.get("/api/get/get-expenditure-categories");
    return res;
  } catch (error) {
    console.error("Failed to fetch expenditure categories", error);
  }
};

export const getExpenditures = async (params?: {
  start_date?: string;
  end_date?: string;
  category_id?: string;
}) => {
  try {
    const res = await axios.get("/api/get/get-expenditures", { params });
    return res;
  } catch (error) {
    console.error("Failed to fetch expenditures", error);
  }
};

export const getOtherIncomes = async (params?: {
  start_date?: string;
  end_date?: string;
}) => {
  try {
    const res = await axios.get("/api/create/create-other-income", { params });
    return res;
  } catch (error) {
    console.error("Failed to fetch other incomes", error);
  }
};

export const getCashDeposits = async () => {
  try {
    const res = await axios.get("/api/create/create-cash-deposit");
    return res;
  } catch (error) {
    console.error("Failed to fetch cash deposits", error);
  }
};




