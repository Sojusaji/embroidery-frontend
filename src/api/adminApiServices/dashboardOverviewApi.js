import api from "../../api/axiosInstance";
export const getOverviewData = async () => {
    try {
        const { data } = await api.get("/api/v1/admins/overview");
        console.log("overview data catched from the API:", data);
        return data;
    } catch (error) {
        console.log("overiew shows error:", error);
    }
}