'use client';

import { useState, useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css'; // Static CSS import

interface LocationMapProps {
    locations: {
        name: string;
        lat: number;
        lng: number;
    }[];
}

export default function LocationMap({ locations }: LocationMapProps) {
    const [isMounted, setIsMounted] = useState(false);

    useEffect(() => {
        setIsMounted(true);

        // Fix Leaflet clean icon issues
        // We do this in useEffect to ensure window is available
        const iconDefault = L.icon({
            iconUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon.png',
            iconRetinaUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon-2x.png',
            shadowUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-shadow.png',
            iconSize: [25, 41],
            iconAnchor: [12, 41],
            popupAnchor: [1, -34],
            shadowSize: [41, 41]
        });
        L.Marker.prototype.options.icon = iconDefault;
    }, []);

    if (!isMounted) {
        return <div className="skeleton" style={{ width: '100%', height: '400px' }} />;
    }

    const center = [15, 0]; // Center on Africa/Atlantic for global view

    return (
        <div style={{ height: '400px', width: '100%', borderRadius: '12px', overflow: 'hidden' }}>
            <MapContainer
                center={center as [number, number]}
                zoom={2}
                minZoom={2}
                style={{ height: '100%', width: '100%' }}
                scrollWheelZoom={false}
                worldCopyJump={true}
            >
                <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
                    url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
                />
                {locations.map((loc, i) => (
                    <Marker key={i} position={[loc.lat, loc.lng]}>
                        <Popup>{loc.name}</Popup>
                    </Marker>
                ))}
            </MapContainer>
        </div>
    );
}
