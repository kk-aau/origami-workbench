var e=`{
  "format": "zhezhi-tutorial-draft",
  "version": 2,
  "draft": {
    "id": "8a29aec9-d7e6-4d57-8753-c12ab0056921",
    "title": "05 辨认 F 折痕的视觉封闭区域",
    "steps": [
      {
        "workspaceId": "diagram",
        "documentRef": "86644c37-28fe-4826-a20f-e464b1ac0894",
        "viewportId": "compare-after",
        "id": "601691e7-a53b-4397-9806-0d8a4c188209",
        "name": "点击左侧封闭区域",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "6c20d2ae-376f-42e5-bcd9-d72e030e910d",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "d7a9236b-892a-4815-83d5-ed4cc5b034e5"
            ],
            "config": {
              "outline": true,
              "color": "#007f82",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.52,
              "priority": 0,
              "padding": 0
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "2796c17e-ee96-424e-835a-141a923dff56",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "d7a9236b-892a-4815-83d5-ed4cc5b034e5"
            ],
            "config": {
              "gesture": "click",
              "duration": 3000,
              "hold": 600,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "0eda668a-9a12-424f-b5a1-a0aa20f0ce7c",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "点击左侧封闭区域",
              "body": "操作后 CP 中有一条 F 折痕，它把画面分成左右两个封闭区域。点击高亮的左半区，先辨认视觉区域的边界。",
              "layout": "subtitle",
              "side": "right",
              "offset": 10,
              "maxWidth": 530,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "58b83046-7afd-4eaf-acc1-382e588ed91e",
            "label": "点击检测",
            "enabled": true,
            "type": "core.clickCheck",
            "version": 1,
            "targetIds": [
              "d7a9236b-892a-4815-83d5-ed4cc5b034e5"
            ],
            "config": {
              "keyboard": true,
              "button": "primary",
              "count": 1,
              "strategy": "any",
              "repeat": true,
              "onError": "keep",
              "errorText": "请点 F 折痕左侧的高亮区域",
              "successText": "目标已命中"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "4e463f3a-4cd2-4c10-8a69-cba3d8ab3fd1",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "58b83046-7afd-4eaf-acc1-382e588ed91e",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 3500
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "58b83046-7afd-4eaf-acc1-382e588ed91e"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "86644c37-28fe-4826-a20f-e464b1ac0894",
        "viewportId": "compare-after",
        "id": "fd53637a-8363-4093-8684-700f9b541f68",
        "name": "点击右侧封闭区域",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "9f225049-cedd-43f1-b250-bd4bcfb3abc9",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "b0d2bb9e-5d30-4385-a36c-98ea18dfb31b"
            ],
            "config": {
              "outline": true,
              "color": "#007f82",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.52,
              "priority": 0,
              "padding": 0
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "a691c0ee-97a9-4df9-91bb-f34575b2f40f",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "b0d2bb9e-5d30-4385-a36c-98ea18dfb31b"
            ],
            "config": {
              "gesture": "click",
              "duration": 3000,
              "hold": 600,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "2c8a8370-2802-416c-9cca-92e928624c52",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "点击右侧封闭区域",
              "body": "现在点击右半区。左右区域可以分别绑定提示，高亮依靠实际 CP 边界定位。",
              "layout": "subtitle",
              "side": "right",
              "offset": 10,
              "maxWidth": 530,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "99f55eb6-57dc-4e28-9bd7-9d32ed143f62",
            "label": "点击检测",
            "enabled": true,
            "type": "core.clickCheck",
            "version": 1,
            "targetIds": [
              "b0d2bb9e-5d30-4385-a36c-98ea18dfb31b"
            ],
            "config": {
              "keyboard": true,
              "button": "primary",
              "count": 1,
              "strategy": "any",
              "repeat": true,
              "onError": "keep",
              "errorText": "请点 F 折痕右侧的高亮区域",
              "successText": "目标已命中"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "d855f522-dbac-40db-be66-14852e2c08e1",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "99f55eb6-57dc-4e28-9bd7-9d32ed143f62",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 3500
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "99f55eb6-57dc-4e28-9bd7-9d32ed143f62"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "86644c37-28fe-4826-a20f-e464b1ac0894",
        "viewportId": "compare-after",
        "id": "fd60c5f5-c9e6-4cd5-939b-68cf1583962e",
        "name": "查看完整材料面",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "d65b025a-6097-41b2-9b93-2dc3d378be19",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "dd5fd382-7b7b-4aa6-b66f-48ee86fdac47"
            ],
            "config": {
              "outline": true,
              "color": "#007f82",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.52,
              "priority": 0,
              "padding": 0
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "57eaf3dd-e392-4735-b7aa-b58c9122dbd1",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "dd5fd382-7b7b-4aa6-b66f-48ee86fdac47"
            ],
            "config": {
              "gesture": "click",
              "duration": 3000,
              "hold": 600,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "06f26fb1-2f8b-4521-bb71-5cdb7702f9d6",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "查看完整材料面",
              "body": "高亮现在覆盖整个材料面。F 折痕保持零折角，纸张仍是一整张；视觉封闭区域可以有两个。观察后点「确认并继续」。",
              "layout": "subtitle",
              "side": "right",
              "offset": 10,
              "maxWidth": 530,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "manual"
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "86644c37-28fe-4826-a20f-e464b1ac0894",
        "viewportId": "compare-after",
        "id": "5d994a7d-fd25-4a5b-b5da-c2b1af2ae70d",
        "name": "分别高亮两个区域",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "e6c6a108-c7af-4850-b280-f61774d9e1a2",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "d7a9236b-892a-4815-83d5-ed4cc5b034e5",
              "b0d2bb9e-5d30-4385-a36c-98ea18dfb31b"
            ],
            "config": {
              "outline": true,
              "color": "#007f82",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.52,
              "priority": 0,
              "padding": 0
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "90f802c7-f347-48fc-ae91-4016998bf4d2",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "d7a9236b-892a-4815-83d5-ed4cc5b034e5",
              "b0d2bb9e-5d30-4385-a36c-98ea18dfb31b"
            ],
            "config": {
              "gesture": "click",
              "duration": 3000,
              "hold": 600,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "4c11bab9-a1f9-42d0-a494-216961f9ad84",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "分别高亮两个区域",
              "body": "两个视觉区域现在同时高亮。作者可为两个区域添加各自的提示，也可用完整材料面提示整张纸。点「确认并继续」结束练习。",
              "layout": "subtitle",
              "side": "right",
              "offset": 10,
              "maxWidth": 530,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "manual"
        }
      }
    ],
    "targets": [
      {
        "id": "d7a9236b-892a-4815-83d5-ed4cc5b034e5",
        "documentRef": "86644c37-28fe-4826-a20f-e464b1ac0894",
        "businessStepId": "e79640bd-d44e-4d02-b5a6-157f5bdd1b2e",
        "stateId": "f270c487-ff64-4cac-94c1-bb8df61b49e5",
        "phase": "after",
        "viewportId": "compare-after",
        "workspaceId": "diagram",
        "kind": "cp-region",
        "locator": {
          "materialId": "[\\"[\\\\\\"704b4bc7-d56c-416e-a87f-1013ee4fc540\\\\\\",\\\\\\"967aa5d2-de39-4d88-907a-bc5448ec6236\\\\\\",\\\\\\"eea6a920-7033-4e97-8017-5d1280cf16a6\\\\\\",\\\\\\"f3f50472-01fe-4bb7-ae9d-dbef65151463\\\\\\"]\\"]",
          "outerSignature": "0,0;0,100000000;50000000,100000000;50000000,0",
          "holeSignatures": [],
          "sourceIds": [
            "704b4bc7-d56c-416e-a87f-1013ee4fc540",
            "967aa5d2-de39-4d88-907a-bc5448ec6236",
            "eea6a920-7033-4e97-8017-5d1280cf16a6",
            "teaching-flat"
          ],
          "policy": "material-boundary-and-creases-v1"
        }
      },
      {
        "id": "b0d2bb9e-5d30-4385-a36c-98ea18dfb31b",
        "documentRef": "86644c37-28fe-4826-a20f-e464b1ac0894",
        "businessStepId": "e79640bd-d44e-4d02-b5a6-157f5bdd1b2e",
        "stateId": "f270c487-ff64-4cac-94c1-bb8df61b49e5",
        "phase": "after",
        "viewportId": "compare-after",
        "workspaceId": "diagram",
        "kind": "cp-region",
        "locator": {
          "materialId": "[\\"[\\\\\\"704b4bc7-d56c-416e-a87f-1013ee4fc540\\\\\\",\\\\\\"967aa5d2-de39-4d88-907a-bc5448ec6236\\\\\\",\\\\\\"eea6a920-7033-4e97-8017-5d1280cf16a6\\\\\\",\\\\\\"f3f50472-01fe-4bb7-ae9d-dbef65151463\\\\\\"]\\"]",
          "outerSignature": "100000000,0;100000000,100000000;50000000,100000000;50000000,0",
          "holeSignatures": [],
          "sourceIds": [
            "704b4bc7-d56c-416e-a87f-1013ee4fc540",
            "eea6a920-7033-4e97-8017-5d1280cf16a6",
            "f3f50472-01fe-4bb7-ae9d-dbef65151463",
            "teaching-flat"
          ],
          "policy": "material-boundary-and-creases-v1"
        }
      },
      {
        "id": "dd5fd382-7b7b-4aa6-b66f-48ee86fdac47",
        "documentRef": "86644c37-28fe-4826-a20f-e464b1ac0894",
        "businessStepId": "e79640bd-d44e-4d02-b5a6-157f5bdd1b2e",
        "stateId": "f270c487-ff64-4cac-94c1-bb8df61b49e5",
        "phase": "after",
        "viewportId": "compare-after",
        "workspaceId": "diagram",
        "kind": "material-face",
        "locator": {
          "materialId": "[\\"[\\\\\\"704b4bc7-d56c-416e-a87f-1013ee4fc540\\\\\\",\\\\\\"967aa5d2-de39-4d88-907a-bc5448ec6236\\\\\\",\\\\\\"eea6a920-7033-4e97-8017-5d1280cf16a6\\\\\\",\\\\\\"f3f50472-01fe-4bb7-ae9d-dbef65151463\\\\\\"]\\"]",
          "outerSignature": "0,0;0,100000000;100000000,100000000;100000000,0",
          "holeSignatures": [],
          "sourceIds": [
            "704b4bc7-d56c-416e-a87f-1013ee4fc540",
            "967aa5d2-de39-4d88-907a-bc5448ec6236",
            "eea6a920-7033-4e97-8017-5d1280cf16a6",
            "f3f50472-01fe-4bb7-ae9d-dbef65151463"
          ]
        }
      }
    ],
    "names": {
      "d7a9236b-892a-4815-83d5-ed4cc5b034e5": "左侧视觉封闭区域",
      "b0d2bb9e-5d30-4385-a36c-98ea18dfb31b": "右侧视觉封闭区域",
      "dd5fd382-7b7b-4aa6-b66f-48ee86fdac47": "完整材料面"
    },
    "workspaceDependencies": []
  },
  "presentation": {
    "version": 1,
    "main": {
      "nodes": {}
    },
    "steps": {}
  }
}`;export{e as default};