import CustomerProfileClient from "@/components/customers/CustomerProfileClient";

export const dynamic = "force-dynamic";

export default function CustomerProfilePage({ params }: { params: { ref: string } }) {
  return <CustomerProfileClient refParam={decodeURIComponent(params.ref)} />;
}
