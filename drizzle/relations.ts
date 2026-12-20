import { relations } from "drizzle-orm/relations";
import { orders, inventoryReservations, products, invoices, orderItems, payments } from "./schema";

export const inventoryReservationsRelations = relations(inventoryReservations, ({one}) => ({
	order: one(orders, {
		fields: [inventoryReservations.orderId],
		references: [orders.id]
	}),
	product: one(products, {
		fields: [inventoryReservations.productId],
		references: [products.id]
	}),
}));

export const ordersRelations = relations(orders, ({many}) => ({
	inventoryReservations: many(inventoryReservations),
	invoices: many(invoices),
	orderItems: many(orderItems),
	payments: many(payments),
}));

export const productsRelations = relations(products, ({many}) => ({
	inventoryReservations: many(inventoryReservations),
	orderItems: many(orderItems),
}));

export const invoicesRelations = relations(invoices, ({one}) => ({
	order: one(orders, {
		fields: [invoices.orderId],
		references: [orders.id]
	}),
}));

export const orderItemsRelations = relations(orderItems, ({one}) => ({
	order: one(orders, {
		fields: [orderItems.orderId],
		references: [orders.id]
	}),
	product: one(products, {
		fields: [orderItems.productId],
		references: [products.id]
	}),
}));

export const paymentsRelations = relations(payments, ({one}) => ({
	order: one(orders, {
		fields: [payments.orderId],
		references: [orders.id]
	}),
}));