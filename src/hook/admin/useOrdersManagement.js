import { useQuery, useMutation, QueryClient, useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { fetchFullOrders, fetchOrderStatusCount, updateOrderStatus } from "../../api/adminApiServices/ordersDataApi";
import { TrainTrack, Variable } from "lucide-react";
import OrderStats from "../../components/admin/orders/OrderStatus";

export const useFetchAllOrders = (status) => {
    console.log('useFetchAllOrders hook called ,status:', status);
    const cleanStatus = (!status || status === 'All') ? undefined : status.toLowerCase();
    return useInfiniteQuery({
        queryKey: ['admin-orders', cleanStatus],
        queryFn: ({ pageParam = null }) => {
            return fetchFullOrders({
                status: cleanStatus,
                limit: 10,
                cursor: pageParam
            })
        },
        initialPageParam: null,
        getNextPageParam: (lastPage) => {
            console.log('last page :', lastPage);
            if (!lastPage?.pagination?.hasNextPage) return undefined;
            return lastPage?.pagination?.nextCursor ?? undefined;
        }

    })
}

export const useFetchOrdersCount = () => {
    return useQuery({
        queryKey: ['admin-orders-status-count'],
        queryFn: fetchOrderStatusCount,
        staleTime: 5 * 60 * 1000,
    })
}

export const useUpdateOrderStatus = () => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationKey: ['orderstatus-update'],
        mutationFn: ({ orderId, newStatus }) => updateOrderStatus(orderId, newStatus),

        onMutate: async ({ orderId, currentStatus, newStatus }) => {
            const cleanCurrentStatus =
                !currentStatus || currentStatus === 'All'
                    ? undefined
                    : currentStatus.toLowerCase();
            const cleanNewStatus = newStatus.toLowerCase();

            await Promise.all([
                queryClient.cancelQueries({ queryKey: ['admin-orders'] }),
                queryClient.cancelQueries({ queryKey: ['admin-orders-status-count'] }),
            ]);

            const previousOrder = queryClient.getQueryData([
                'admin-orders',
                cleanCurrentStatus,
            ]);
            const previousTargetOrder = queryClient.getQueryData([
                'admin-orders',
                cleanNewStatus,
            ]);
            const previousStatusCounts = queryClient.getQueryData([
                'admin-orders-status-count',
            ]);

            let newItem = null;
            let previousItemStatus = cleanCurrentStatus;

            queryClient.setQueryData(['admin-orders', cleanCurrentStatus], (oldData) => {
                if (!oldData) return oldData;

                return {
                    ...oldData,
                    pages: oldData.pages.map((page) => ({
                        ...page,
                        orders: page.orders.flatMap((order) => {
                            if (order.id !== orderId) return [order];

                            previousItemStatus = order.orderStatus?.toLowerCase();
                            newItem = { ...order, orderStatus: newStatus };
                            console.log('newItem:',newItem);
                            // Keep in place on "All" tab; remove when filtered by a specific status
                            return cleanCurrentStatus === undefined ? [newItem] : [];
                        }),
                    })),
                };
            });

            if (newItem && cleanCurrentStatus !== cleanNewStatus) {
                queryClient.setQueryData(['admin-orders', cleanNewStatus], (targetOrder) => {
                    if (!targetOrder?.pages?.length) return targetOrder;

                    return {
                        ...targetOrder,
                        pages: targetOrder.pages.map((page, pageIndex) =>
                            pageIndex === 0
                                ? {
                                    ...page,
                                    orders: [
                                        newItem,
                                        ...page.orders.filter((order) => order.id !== orderId),
                                    ],
                                }
                                : page
                        ),
                    };
                });
            }

            if (newItem && previousItemStatus !== cleanNewStatus) {
                queryClient.setQueryData(['admin-orders-status-count'], (oldStatus) => {
                    if (!oldStatus?.ordersCount) return oldStatus;

                    const nextCounts = { ...oldStatus.ordersCount };
                    if (previousItemStatus) {
                        nextCounts[previousItemStatus] = Math.max(
                            0,
                            (nextCounts[previousItemStatus] || 0) - 1
                        );
                    }
                    nextCounts[cleanNewStatus] = (nextCounts[cleanNewStatus] || 0) + 1;

                    return {
                        ...oldStatus,
                        ordersCount: nextCounts,
                    };
                });
            }

            return {
                previousOrder,
                previousStatusCounts,
                previousTargetOrder,
                cleanCurrentStatus,
                cleanNewStatus,
            };
        },

        onError: (error, variables, context) => {
            console.error('Order status update failed:', error);
            if (!context) return;

            if (context.previousOrder !== undefined) {
                queryClient.setQueryData(
                    ['admin-orders', context.cleanCurrentStatus],
                    context.previousOrder
                );
            }
            if (context.previousStatusCounts !== undefined) {
                queryClient.setQueryData(
                    ['admin-orders-status-count'],
                    context.previousStatusCounts
                );
            }
            if (context.previousTargetOrder !== undefined) {
                queryClient.setQueryData(
                    ['admin-orders', context.cleanNewStatus],
                    context.previousTargetOrder
                );
            }
        },

        onSettled: () => {
            queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
            queryClient.invalidateQueries({ queryKey: ['admin-orders-status-count'] });
        },
    });
};