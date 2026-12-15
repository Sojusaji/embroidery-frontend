import api from "../api/axiosInstance.js";



export const razorpayVerification = async (payloads) => {
    
    try {
        const { data } = await api.post('/api/v1/payments/verify', payloads)
        return data;
    } catch (error) {
        throw error;
    }
}