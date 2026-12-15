import { useMutation } from "@tanstack/react-query";
import { razorpayVerification  } from "../api/verificationApi.js";

export const useRazorpay = () => {
    return useMutation({
        mutationKey: ['razorpay-verificaiton'],
        mutationFn: razorpayVerification
    })
}