import { useMutation } from "@tanstack/react-query";
import {postalCodeLookup } from "../api/pincodeApi";

export const usePostalCode = () => {
    return useMutation({
        mutationKey: ['postalcode-lookup'],
        mutationFn: postalCodeLookup
    })
}