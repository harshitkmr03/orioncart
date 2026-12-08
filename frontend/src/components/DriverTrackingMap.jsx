import React, { useEffect } from 'react';
import { CircleMarker, MapContainer, Polyline, Popup, TileLayer, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

const MapRecenter = ({ center }) => {
    const map = useMap();
    useEffect(() => {
        if (center) {
            map.setView(center, map.getZoom());
        }
    }, [center, map]);
    return null;
};

const DriverTrackingMap = ({ order }) => {
    const driverLat = Number(order?.driverLatitude);
    const driverLon = Number(order?.driverLongitude);
    const destLat = Number(order?.deliveryLatitude);
    const destLon = Number(order?.deliveryLongitude);

    const hasDriver = Number.isFinite(driverLat) && Number.isFinite(driverLon);
    const hasDest = Number.isFinite(destLat) && Number.isFinite(destLon);

    if (!hasDriver) return null;

    const center = [driverLat, driverLon];

    return (
        <div className="relative z-0 mt-4 overflow-hidden rounded-2xl border border-indigo-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-100 bg-indigo-50/70 px-4 py-2.5 text-xs">
                <span className="font-semibold text-indigo-900">
                    Live Rider Map {order?.awbNumber ? `• AWB ${order.awbNumber}` : ''}
                </span>
                <span className="text-indigo-700">
                    {order?.driverName || 'Assigned Rider'}
                    {order?.driverPhone ? ` • ${order.driverPhone}` : ''}
                </span>
            </div>
            <MapContainer center={center} zoom={14} scrollWheelZoom={false} className="h-52 w-full">
                <MapRecenter center={center} />
                <TileLayer
                    attribution='&copy; OpenStreetMap'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                {hasDest && (
                    <Polyline
                        positions={[center, [destLat, destLon]]}
                        pathOptions={{ color: '#4f46e5', weight: 3, dashArray: '6, 6' }}
                    />
                )}
                <CircleMarker
                    center={center}
                    radius={9}
                    pathOptions={{ color: '#ffffff', weight: 2, fillColor: '#4f46e5', fillOpacity: 1 }}
                >
                    <Popup>
                        <div className="text-xs">
                            <p className="font-semibold">{order?.driverName || 'Rider'}</p>
                            <p>{driverLat.toFixed(4)}, {driverLon.toFixed(4)}</p>
                        </div>
                    </Popup>
                </CircleMarker>
                {hasDest && (
                    <CircleMarker
                        center={[destLat, destLon]}
                        radius={8}
                        pathOptions={{ color: '#ffffff', weight: 2, fillColor: '#059669', fillOpacity: 1 }}
                    >
                        <Popup>
                            <p className="text-xs font-semibold">Delivery Destination</p>
                        </Popup>
                    </CircleMarker>
                )}
            </MapContainer>
        </div>
    );
};

export default DriverTrackingMap;
