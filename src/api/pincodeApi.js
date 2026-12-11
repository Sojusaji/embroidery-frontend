import api from "./axiosInstance";

export const postalCodeLookup = async ({ pincode }) => {
    console.log('postalCodeLookup api function called:', pincode);
    try {
        const { data } = await api.post('/api/v1/pincode/pincode-lookup',{ pincode});
        console.log('recieved data from pincode service:', data);
        return data
    } catch (error) {
        throw error;
    }

}