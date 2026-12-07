import { useQuery } from "@tanstack/react-query";
import { getOverviewData } from "../../api/adminApiServices/dashboardOverviewApi.js";

export const useGetOverview = () => {
    console.log('useGetOverview called')
    return useQuery({
        queryKey: ['admin-overview'],
        queryFn: getOverviewData
    })
}