import { IuserDTO } from "./user.dto";

export interface IDeviceDTOut {
    id: string;
    platform: string;
    pushToken: string;
    clientId: string;
    client: IuserDTO;
    createdAt: string;
    updatedAt: string;
}